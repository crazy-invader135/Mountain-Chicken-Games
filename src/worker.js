// Accounts and cloud saves. Everything outside /api/ is served straight from /public.
const COOKIE = "__Host-session";
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_SAVE_BYTES = 256 * 1024;
const MAX_SAVES = 200;

class Refuse extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const json = (data, status = 200, headers = {}) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });

const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
const unhex = (s) => Uint8Array.from(s.match(/../g), (h) => parseInt(h, 16));
const randomHex = (bytes) => hex(crypto.getRandomValues(new Uint8Array(bytes)));
const sha256 = async (text) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));

// `key` already went through 600,000 rounds of PBKDF2 in the browser (see public/js/account.js),
// so this only needs to be a salted hash cheap enough for the free Workers CPU limit.
async function hashKey(key, salt) {
  const base = await crypto.subtle.importKey("raw", unhex(key), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(
    await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: unhex(salt), iterations: 5000 }, base, 256),
  );
}

async function readBody(request, max = 4096) {
  const text = await request.text();
  if (new TextEncoder().encode(text).length > max) throw new Refuse(413, "That’s too big to save.");
  try {
    const body = JSON.parse(text);
    if (body && typeof body === "object") return body;
  } catch {}
  throw new Refuse(400, "Bad request.");
}

function readKey(body) {
  if (typeof body.key !== "string" || !/^[0-9a-f]{64}$/.test(body.key)) throw new Refuse(400, "Bad request.");
  return body.key;
}

async function limit(limiter, key) {
  const { success } = await limiter.limit({ key });
  if (!success) throw new Refuse(429, "Too many tries. Wait a minute and try again.");
}
const limitIp = (request, env) => limit(env.AUTH_LIMIT, `ip:${request.headers.get("CF-Connecting-IP")}`);

function sessionToken(request) {
  const cookies = request.headers.get("Cookie") ?? "";
  return cookies.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([0-9a-f]{64})(?:;|$)`))?.[1];
}

async function findUser(request, env) {
  const token = sessionToken(request);
  if (!token) return null;
  return env.DB.prepare(
    "SELECT users.* FROM sessions JOIN users ON users.id = sessions.user_id WHERE token_hash = ? AND expires_at > ?",
  ).bind(await sha256(token), Date.now()).first();
}

async function requireUser(request, env) {
  const user = await findUser(request, env);
  if (!user) throw new Refuse(401, "Sign in first.");
  return user;
}

const cookie = (value, maxAge) => ({
  "Set-Cookie": `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`,
});

async function startSession(env, user, status) {
  const token = randomHex(32);
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND expires_at <= ?").bind(user.id, now),
    env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
      .bind(await sha256(token), user.id, now + SESSION_MS),
  ]);
  return json({ user: { username: user.username } }, status, cookie(token, SESSION_MS / 1000));
}

async function checkKey(user, key) {
  // Unknown usernames do the same work, so timing doesn't reveal which ones exist.
  const hash = await hashKey(key, user?.salt ?? "00".repeat(16));
  return crypto.subtle.timingSafeEqual(hash, unhex(user?.hash ?? "00".repeat(32))) && Boolean(user);
}

async function signup(request, env) {
  await limitIp(request, env);
  const body = await readBody(request);
  const key = readKey(body);
  if (typeof body.username !== "string" || !/^[A-Za-z0-9_]{3,20}$/.test(body.username)) {
    throw new Refuse(400, "Usernames are 3 to 20 letters, numbers or underscores.");
  }
  const salt = randomHex(16);
  const user = await env.DB.prepare(
    "INSERT INTO users (username, salt, hash, created_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING RETURNING id, username",
  ).bind(body.username, salt, hex(await hashKey(key, salt)), Date.now()).first();
  if (!user) throw new Refuse(409, "That username is taken.");
  return startSession(env, user, 201);
}

async function login(request, env) {
  await limitIp(request, env);
  const body = await readBody(request);
  const key = readKey(body);
  const username = String(body.username ?? "").toLowerCase().slice(0, 20);
  await limit(env.AUTH_LIMIT, `user:${username}`);
  const user = await env.DB.prepare("SELECT * FROM users WHERE username = ?").bind(username).first();
  if (!(await checkKey(user, key))) throw new Refuse(401, "Wrong username or password.");
  return startSession(env, user, 200);
}

async function logout(request, env) {
  const token = sessionToken(request);
  if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(token)).run();
  return json({}, 200, cookie("", 0));
}

async function deleteAccount(request, env) {
  await limitIp(request, env);
  const user = await requireUser(request, env);
  const key = readKey(await readBody(request));
  if (!(await checkKey(user, key))) throw new Refuse(403, "Wrong password.");
  await env.DB.batch([
    env.DB.prepare("DELETE FROM saves WHERE user_id = ?").bind(user.id),
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(user.id),
    env.DB.prepare("DELETE FROM users WHERE id = ?").bind(user.id),
  ]);
  return json({}, 200, cookie("", 0));
}

async function saves(request, env, game) {
  const user = await requireUser(request, env);
  if (game === undefined) {
    const { results } = await env.DB.prepare(
      "SELECT game, updated_at AS updatedAt FROM saves WHERE user_id = ? ORDER BY updated_at DESC",
    ).bind(user.id).all();
    return json({ saves: results });
  }
  if (!/^[a-z0-9-]{1,64}$/.test(game)) throw new Refuse(400, "Bad game id.");

  if (request.method === "GET") {
    const row = await env.DB.prepare("SELECT data, updated_at FROM saves WHERE user_id = ? AND game = ?")
      .bind(user.id, game).first();
    return json({ save: row && { data: JSON.parse(row.data), updatedAt: row.updated_at } });
  }

  await limit(env.SAVE_LIMIT, `user:${user.id}`);
  if (request.method === "DELETE") {
    await env.DB.prepare("DELETE FROM saves WHERE user_id = ? AND game = ?").bind(user.id, game).run();
    return json({});
  }

  const { data } = await readBody(request, MAX_SAVE_BYTES);
  if (data === undefined) throw new Refuse(400, "Bad request.");
  const updatedAt = Date.now();
  const { meta } = await env.DB.prepare(
    `INSERT INTO saves (user_id, game, data, updated_at)
     SELECT ?1, ?2, ?3, ?4
     WHERE (SELECT COUNT(*) FROM saves WHERE user_id = ?1 AND game <> ?2) < ?5
     ON CONFLICT (user_id, game) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
  ).bind(user.id, game, JSON.stringify(data), updatedAt, MAX_SAVES).run();
  if (!meta.changes) throw new Refuse(409, "Your account is full. Delete an old save first.");
  return json({ updatedAt });
}

async function route(request, env) {
  const url = new URL(request.url);
  const [, , name, game, ...rest] = url.pathname.split("/");
  const { method } = request;

  // Other websites can't make changes on a player's behalf.
  if (method !== "GET" && request.headers.get("Origin") !== url.origin) throw new Refuse(403, "Bad origin.");

  if (name === "saves" && !rest.length) {
    if (game === undefined ? method === "GET" : ["GET", "PUT", "DELETE"].includes(method)) return saves(request, env, game);
  } else if (game === undefined) {
    if (method === "GET" && name === "me") {
      const user = await findUser(request, env);
      return json({ user: user && { username: user.username } });
    }
    if (method === "POST" && name === "signup") return signup(request, env);
    if (method === "POST" && name === "login") return login(request, env);
    if (method === "POST" && name === "logout") return logout(request, env);
    if (method === "POST" && name === "delete-account") return deleteAccount(request, env);
  }
  throw new Refuse(404, "Not found.");
}

export default {
  async fetch(request, env) {
    if (!new URL(request.url).pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    try {
      return await route(request, env);
    } catch (err) {
      if (err instanceof Refuse) return json({ error: err.message }, err.status);
      console.error(err);
      return json({ error: "Something went wrong. Try again." }, 500);
    }
  },
};
