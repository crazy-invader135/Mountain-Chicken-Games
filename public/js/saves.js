// Save games. Use this from any game on the site:
//
//   import { load, save } from "/js/saves.js";
//   const state = (await load("my-game")) ?? { level: 1 };
//   await save("my-game", state);
//
// Signed in: saves go to the player's account. Signed out: they stay in this browser,
// and move into the account the first time the player loads that game while signed in.
// The game id is lowercase letters, numbers and dashes. The state can be anything JSON can hold, up to 256 KB.
import { api, currentUser } from "./api.js";

const key = (game) => `mcg-save:${game}`;

export async function load(game) {
  const local = localStorage.getItem(key(game));
  if (!(await currentUser())) return local === null ? null : JSON.parse(local);

  const { save: cloud } = await api("GET", `/saves/${game}`);
  if (cloud) return cloud.data;
  if (local === null) return null;
  const data = JSON.parse(local);
  await api("PUT", `/saves/${game}`, { data });
  localStorage.removeItem(key(game));
  return data;
}

export async function save(game, data) {
  if (await currentUser()) await api("PUT", `/saves/${game}`, { data });
  else localStorage.setItem(key(game), JSON.stringify(data));
}
