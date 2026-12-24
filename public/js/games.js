// Fills every [data-games] list from /games/games.json. See the README for how to add a game.
const lists = document.querySelectorAll("[data-games]");
const empty = document.querySelector("[data-empty]");
const latest = document.querySelector("[data-latest]");

function card(game) {
  const li = document.createElement("li");
  const a = document.createElement("a");
  a.className = "card";
  a.href = `/games/${game.id}/`;
  const cover = document.createElement("div");
  cover.className = "cover";
  const img = new Image();
  img.alt = "";
  img.src = game.cover ? `/games/${game.id}/${game.cover}` : "/img/logo.svg";
  img.classList.toggle("blank", !game.cover);
  cover.append(img);
  const h = document.createElement("h3");
  h.textContent = game.title;
  const p = document.createElement("p");
  p.textContent = game.blurb;
  a.append(cover, h, p);
  li.append(a);
  return li;
}

try {
  const res = await fetch("/games/games.json");
  if (!res.ok) throw new Error(`games.json: ${res.status}`);
  const games = await res.json();
  for (const list of lists) list.append(...games.slice(0, Number(list.dataset.games) || undefined).map(card));
  if (empty) empty.hidden = games.length > 0;
  if (latest) latest.hidden = games.length === 0;
} catch (err) {
  console.error(err);
  document.querySelector("[data-games-error]")?.removeAttribute("hidden");
}
