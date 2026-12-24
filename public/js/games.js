// Fills every [data-games] list from /games/games.json. The games page shows the first game large in [data-feature]. See the README for how to add a game.
const lists = document.querySelectorAll("[data-games]");
const empty = document.querySelector("[data-empty]");
const latest = document.querySelector("[data-latest]");
const feature = document.querySelector("[data-feature]");

function card(game) {
  const a = document.createElement("a");
  a.className = "card";
  a.href = `/games/${game.id}/`;
  const cover = document.createElement("div");
  cover.className = "cover";
  const img = new Image();
  img.alt = "";
  img.decoding = "async"; // keeps the frog smooth while covers load
  img.src = game.cover ? `/games/${game.id}/${game.cover}` : "/img/logo.svg";
  img.classList.toggle("blank", !game.cover);
  cover.append(img);
  const info = document.createElement("div");
  info.className = "info";
  const h = document.createElement(latest ? "h3" : "h2"); // the home page has its own "New games" h2
  h.textContent = game.title;
  const p = document.createElement("p");
  p.textContent = game.blurb;
  info.append(h, p);
  a.append(cover, info);
  return a;
}

function item(game) {
  const li = document.createElement("li");
  li.append(card(game));
  return li;
}

function big(game) {
  const a = card(game);
  const play = document.createElement("span");
  play.className = "btn";
  play.textContent = "Play";
  a.lastChild.append(play);
  return a;
}

try {
  const res = await fetch("/games/games.json");
  if (!res.ok) throw new Error(`games.json: ${res.status}`);
  const games = await res.json();
  if (feature && games.length) feature.append(big(games[0]));
  const rest = feature ? games.slice(1) : games;
  for (const list of lists) list.append(...rest.slice(0, Number(list.dataset.games) || undefined).map(item));
  if (empty) empty.hidden = games.length > 0;
  if (latest) latest.hidden = games.length === 0;
} catch (err) {
  console.error(err);
  document.querySelector("[data-games-error]")?.removeAttribute("hidden");
}
