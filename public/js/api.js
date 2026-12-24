// Small wrapper around the account API. Throws an Error whose message can be shown to the player.
export async function api(method, path, body) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? {} : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw Object.assign(new Error("Couldn’t connect. Check your internet and try again."), { status: 0 });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || "Something went wrong. Try again."), { status: res.status });
  return data;
}

let me;
// Resolves to { username } or null when signed out.
export const currentUser = () => (me ??= api("GET", "/me").then((r) => r.user));
