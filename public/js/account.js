import { api, currentUser } from "./api.js";

const $ = (s) => document.querySelector(s);
const form = $("[data-auth]");
const error = $("#auth-error");
const submit = $("[data-submit]");
let mode = "login";

// The password never leaves the browser. It's stretched here first, and the server
// salts and hashes the result again before storing it.
async function passwordKey(username, password) {
  const enc = new TextEncoder();
  const base = await crypto.subtle.importKey("raw", enc.encode(password.normalize("NFKC")), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", iterations: 600_000, salt: enc.encode(`mountainchickengames:${username.toLowerCase()}`) },
    base,
    256,
  );
  return Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, "0")).join("");
}

function setMode(next) {
  mode = next;
  const signup = mode === "signup";
  for (const b of document.querySelectorAll("[data-mode]")) b.setAttribute("aria-pressed", b.dataset.mode === mode);
  for (const el of document.querySelectorAll("[data-signup-only]")) el.hidden = !signup;
  $("[data-title]").textContent = submit.textContent = signup ? "Create account" : "Sign in";
  form.password.autocomplete = signup ? "new-password" : "current-password";
  fail("");
}

function fail(message, field) {
  error.textContent = message;
  for (const input of [form.username, form.password]) input.setAttribute("aria-invalid", input === field);
  field?.focus();
}

for (const b of document.querySelectorAll("[data-mode]")) b.addEventListener("click", () => setMode(b.dataset.mode));

$("[data-reveal]").addEventListener("click", (e) => {
  const show = form.password.type === "password";
  form.password.type = show ? "text" : "password";
  e.currentTarget.textContent = show ? "Hide" : "Show";
  e.currentTarget.setAttribute("aria-pressed", show);
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const username = form.username.value.trim();
  const password = form.password.value;
  if (!username) return fail("Enter your username.", form.username);
  if (!password) return fail("Enter your password.", form.password);
  if (mode === "signup") {
    if (!/^\w{3,20}$/.test(username)) return fail("Usernames are 3 to 20 letters, numbers or underscores.", form.username);
    if (password.length < 8) return fail("Use at least 8 characters for the password.", form.password);
  }
  fail("");
  submit.disabled = true;
  try {
    const { user } = await api("POST", `/${mode}`, { username, key: await passwordKey(username, password) });
    form.reset();
    await showAccount(user);
  } catch (err) {
    fail(err.message, err.status === 409 ? form.username : undefined);
  } finally {
    submit.disabled = false;
  }
});

async function showAccount(user) {
  $("[data-account]").textContent = $("[data-name]").textContent = user.username;
  document.title = `${user.username} · MountainChickenGames`;
  $("[data-view=out]").hidden = true;
  $("[data-view=in]").hidden = false;
  $("[data-delete]").addEventListener("submit", (e) => removeAccount(e, user));
  await showSaves();
}

async function showSaves() {
  try {
    const [{ saves }, games] = await Promise.all([api("GET", "/saves"), fetch("/games/games.json").then((r) => r.json())]);
    const titles = new Map(games.map((g) => [g.id, g.title]));
    $("[data-saves]").replaceChildren(...saves.map((s) => saveRow(s, titles.get(s.game) ?? s.game)));
    $("[data-saves]").hidden = saves.length === 0;
    $("[data-no-saves]").hidden = saves.length > 0;
  } catch (err) {
    $("[data-account-error]").textContent = err.message;
  }
}

function saveRow(save, title) {
  const li = document.createElement("li");
  const text = document.createElement("div");
  const name = document.createElement("b");
  name.textContent = title;
  const when = document.createElement("small");
  when.textContent = `Saved ${new Date(save.updatedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}`;
  text.append(name, when);
  const del = document.createElement("button");
  del.type = "button";
  del.textContent = "Delete";
  del.setAttribute("aria-label", `Delete ${title} save`);
  del.addEventListener("click", async () => {
    if (!confirm(`Delete your ${title} save? This can’t be undone.`)) return;
    try {
      await api("DELETE", `/saves/${save.game}`);
      await showSaves();
    } catch (err) {
      $("[data-account-error]").textContent = err.message;
    }
  });
  li.append(text, del);
  return li;
}

$("[data-sign-out]").addEventListener("click", async () => {
  try {
    await api("POST", "/logout", {});
    location.reload();
  } catch (err) {
    $("[data-account-error]").textContent = err.message;
  }
});

async function removeAccount(e, user) {
  e.preventDefault();
  const button = e.target.querySelector("button");
  button.disabled = true;
  try {
    await api("POST", "/delete-account", { key: await passwordKey(user.username, $("#confirm-password").value) });
    location.href = "/";
  } catch (err) {
    $("[data-delete-error]").textContent = err.message;
    button.disabled = false;
  }
}

try {
  const user = await currentUser();
  if (user) await showAccount(user);
  else $("[data-view=out]").hidden = false;
} catch {
  $("[data-load-error]").hidden = false;
}
