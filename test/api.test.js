// Runs against a local server: `npm run dev` in one terminal, `npm test` in another.
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

const BASE = process.env.BASE_URL ?? "http://localhost:8787";
const id = () => randomBytes(4).toString("hex");
const key = () => randomBytes(32).toString("hex");
const ip = () => `10.${[...randomBytes(3)].join(".")}`;

// One browser: keeps its cookie, and has its own address so tests don't share a rate limit.
function browser() {
  const address = ip();
  let cookie = "";
  return async (method, path, body, headers = {}) => {
    const res = await fetch(`${BASE}/api${path}`, {
      method,
      headers: { Origin: BASE, Cookie: cookie, "CF-Connecting-IP": address, ...headers },
      body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    return { status: res.status, set, body: await res.json() };
  };
}
async function player() {
  const call = browser(), username = `t_${id()}`, k = key();
  const res = await call("POST", "/signup", { username, key: k });
  assert.equal(res.status, 201);
  return { call, username, key: k, set: res.set };
}

test("sign up, sign out, sign in", async () => {
  const p = await player();
  assert.match(p.set, /HttpOnly; Secure; SameSite=Lax/);
  assert.deepEqual((await p.call("GET", "/me")).body.user, { username: p.username });
  await p.call("POST", "/logout", {});
  assert.equal((await p.call("GET", "/me")).body.user, null);
  assert.equal((await p.call("POST", "/login", { username: p.username, key: key() })).status, 401);
  assert.equal((await p.call("POST", "/login", { username: `no_${id()}`, key: p.key })).status, 401);
  assert.equal((await p.call("POST", "/login", { username: p.username.toUpperCase(), key: p.key })).status, 200);
});

test("signing out kills the session on the server", async () => {
  const p = await player();
  const stolen = p.set.split(";")[0];
  await p.call("POST", "/logout", {});
  assert.equal((await browser()("GET", "/me", undefined, { Cookie: stolen })).body.user, null);
});

test("usernames are unique in any case, and checked", async () => {
  const p = await player();
  const other = browser();
  assert.equal((await other("POST", "/signup", { username: p.username.toUpperCase(), key: key() })).status, 409);
  for (const username of ["ab", "a".repeat(21), "has space", "<b>hi</b>", 5, null]) {
    assert.equal((await other("POST", "/signup", { username, key: key() })).status, 400);
  }
  assert.equal((await other("POST", "/signup", { username: `t_${id()}`, key: "plaintext" })).status, 400);
});

test("saves round trip and stay private", async () => {
  const a = await player(), b = await player();
  const data = { level: 3, name: "Åsa 🐸", list: [1, null] };
  assert.equal((await a.call("PUT", "/saves/hop", { data })).status, 200);
  assert.deepEqual((await a.call("GET", "/saves/hop")).body.save.data, data);
  await a.call("PUT", "/saves/hop", { data: 0 });
  assert.equal((await a.call("GET", "/saves/hop")).body.save.data, 0);
  assert.equal((await a.call("GET", "/saves")).body.saves.length, 1);
  assert.equal((await b.call("GET", "/saves/hop")).body.save, null);
  await b.call("DELETE", "/saves/hop");
  assert.equal((await a.call("GET", "/saves/hop")).body.save.data, 0);
  await a.call("DELETE", "/saves/hop");
  assert.equal((await a.call("GET", "/saves/hop")).body.save, null);
});

test("bad requests are refused", async () => {
  const p = await player();
  assert.equal((await browser()("GET", "/saves")).status, 401);
  assert.equal((await browser()("PUT", "/saves/hop", { data: 1 })).status, 401);
  assert.equal((await p.call("PUT", "/saves/hop", { data: 1 }, { Origin: "https://evil.example" })).status, 403);
  assert.equal((await p.call("PUT", "/saves/Bad_Id", { data: 1 })).status, 400);
  assert.equal((await p.call("PUT", "/saves/hop", {})).status, 400);
  assert.equal((await p.call("PUT", "/saves/hop", "not json")).status, 400);
  assert.equal((await p.call("PUT", "/saves/hop", { data: "x".repeat(300_000) })).status, 413);
  assert.equal((await p.call("GET", "/nope")).status, 404);
});

test("deleting an account needs the password and removes everything", async () => {
  const p = await player();
  await p.call("PUT", "/saves/hop", { data: 1 });
  assert.equal((await p.call("POST", "/delete-account", { key: key() })).status, 403);
  assert.equal((await p.call("POST", "/delete-account", { key: p.key })).status, 200);
  assert.equal((await p.call("GET", "/me")).body.user, null);
  assert.equal((await p.call("POST", "/login", { username: p.username, key: p.key })).status, 401);
  assert.equal((await p.call("POST", "/signup", { username: p.username, key: p.key })).status, 201);
  assert.equal((await p.call("GET", "/saves/hop")).body.save, null);
});

test("password guessing is rate limited", async () => {
  const username = `t_${id()}`;
  const codes = await Promise.all(
    Array.from({ length: 25 }, () => browser()("POST", "/login", { username, key: key() }).then((r) => r.status)),
  );
  assert.ok(codes.includes(429), codes.join());
});
