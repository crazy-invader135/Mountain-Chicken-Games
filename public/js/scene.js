// The frog on the home page. It hops along the front ridge to wherever you click.
const svg = document.querySelector(".scene");
const hero = document.querySelector(".hero");
const ridge = svg.querySelector("#ridge");
const frog = svg.querySelector("#frog");
const pose = svg.querySelector("#pose");
const sitting = svg.querySelector("#sit");
const leaping = svg.querySelector("#leap");
const calm = () => document.documentElement.dataset.motion !== "on";

const SIZE = 0.95;
const REACH = 260; // longest single hop, in scene units
const HOME = 760;

// Ridge height at any x, from evenly spaced samples along the path.
const total = ridge.getTotalLength();
const samples = Array.from({ length: 401 }, (_, i) => ridge.getPointAtLength((total * i) / 400));
function ground(x) {
  const i = Math.max(1, samples.findIndex((p) => p.x >= x));
  const a = samples[i - 1], b = samples[i];
  return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x) + 2;
}
const slope = (x) => (Math.atan2(ground(x + 40) - ground(x - 40), 80) * 180) / Math.PI;

const toScene = (clientX) => new DOMPoint(clientX, 0).matrixTransform(svg.getScreenCTM().inverse()).x;
function clamp(x) {
  const box = hero.getBoundingClientRect();
  return Math.min(Math.max(x, toScene(box.left) + 90), toScene(box.right) - 90);
}

let x = HOME, target = HOME, face = 1, frame = 0;

function draw(px, py, angle, sx, sy, air) {
  frog.setAttribute("transform", `translate(${px} ${py})`);
  pose.setAttribute("transform", `rotate(${angle}) scale(${face * SIZE * sx} ${SIZE * sy})`);
  sitting.setAttribute("display", air ? "none" : "inline");
  leaping.setAttribute("display", air ? "inline" : "none");
}
const rest = () => draw(x, ground(x), slope(x), 1, 1, false);

function go(to) {
  target = clamp(to);
  if (calm()) {
    face = Math.sign(target - x) || face;
    x = target;
    rest();
    return;
  }
  if (!frame) hop();
}

function hop() {
  const gap = target - x;
  if (Math.abs(gap) < 12) { frame = 0; rest(); return; }
  face = Math.sign(gap);
  const hops = Math.ceil(Math.abs(gap) / REACH);
  const from = x, to = x + gap / hops;
  const y0 = ground(from), y1 = ground(to);
  const dist = Math.abs(to - from);
  const lift = 40 + dist * 0.35;
  const CROUCH = 110, FLY = 260 + dist * 0.8, LAND = 150;
  let start;

  const step = (now) => {
    const t = now - (start ??= now);
    if (t < CROUCH) {
      const k = Math.sin((t / CROUCH) * (Math.PI / 2));
      draw(from, y0, slope(from), 1 + 0.08 * k, 1 - 0.18 * k, false);
    } else if (t < CROUCH + FLY) {
      const k = (t - CROUCH) / FLY;
      x = from + (to - from) * k;
      const y = y0 + (y1 - y0) * k - lift * 4 * k * (1 - k);
      draw(x, y, face * (-22 + 50 * k), 1, 1, true);
    } else if (t < CROUCH + FLY + LAND) {
      const k = Math.sin(((t - CROUCH - FLY) / LAND) * Math.PI);
      draw(to, y1, slope(to), 1 + 0.1 * k, 1 - 0.2 * k, false);
    } else {
      x = to;
      hop();
      return;
    }
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
}

hero.addEventListener("click", (e) => {
  if (!e.target.closest(".hero-text")) go(toScene(e.clientX));
});
addEventListener("keydown", (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === "ArrowLeft") go(target - 180);
  if (e.key === "ArrowRight") go(target + 180);
});
addEventListener("resize", () => {
  target = clamp(target);
  if (!frame) { x = target; rest(); }
});

// Arrive: hop in from the left edge.
target = clamp(HOME);
if (calm()) x = target;
else x = Math.max(target - REACH * 2, toScene(hero.getBoundingClientRect().left) - 120);
rest();
if (!calm()) setTimeout(() => go(target), 350);
