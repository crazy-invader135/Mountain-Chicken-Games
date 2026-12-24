import { currentUser } from "./api.js";

// The little frog in the menu sits on the current page and hops to whatever you point at.
const nav = document.querySelector(".nav");
const frog = nav.querySelector(".hopper");
const links = [...nav.querySelectorAll("a")];
const home = nav.querySelector("[aria-current]");
const root = document.documentElement;
const phone = matchMedia("(max-width: 800px)");
let at = null;
let hop = null;

function spot(link) {
  const h = frog.offsetWidth * 0.74;
  return phone.matches
    ? { x: link.offsetLeft + (link.offsetWidth - frog.offsetWidth) / 2, y: -h - 1 }
    : { x: link.offsetLeft + link.offsetWidth - frog.offsetWidth - 2, y: link.offsetTop + link.offsetHeight - h - 2 };
}
const place = ({ x, y }) => `translate(${x}px, ${y}px)`;

function sit(link) {
  hop?.cancel();
  frog.classList.remove("air");
  at = link;
  frog.style.transform = place(spot(link));
}

function hopTo(link) {
  if (!link || link === at) return;
  if (root.dataset.motion !== "on" || !at) return sit(link);
  const now = new DOMMatrix(getComputedStyle(frog).transform);
  const a = { x: now.e, y: now.f };
  const b = spot(link);
  hop?.cancel();
  at = link;
  const flip = phone.matches && b.x < a.x ? " scaleX(-1)" : "";
  const top = { x: (a.x + b.x) / 2 + (phone.matches ? 0 : 12), y: Math.min(a.y, b.y) - 16 };
  frog.style.transform = place(b);
  frog.classList.add("air");
  hop = frog.animate(
    [
      { transform: place(a) + flip, easing: "ease-out" },
      { transform: `${place(top)}${flip} rotate(-12deg)`, easing: "ease-in" },
      { transform: `${place(b)}${flip} rotate(10deg)` },
    ],
    { duration: 300 },
  );
  hop.onfinish = () => {
    frog.classList.remove("air");
    frog.animate([{ scale: "1.14 .8" }, { scale: "1 1" }], { duration: 180, easing: "ease-out" });
  };
}

if (home) {
  frog.style.transformOrigin = "50% 100%";
  sit(home);
  frog.classList.add("ready");
  for (const link of links) {
    link.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && hopTo(link));
    link.addEventListener("focus", () => link.matches(":focus-visible") && hopTo(link));
    link.addEventListener("blur", () => hopTo(home));
  }
  nav.addEventListener("pointerleave", () => hopTo(home));
  addEventListener("resize", () => sit(home));
  document.fonts.ready.then(() => at === home && sit(home));
}

const toggle = document.querySelector(".motion");
const label = () => { toggle.textContent = `Animations: ${root.dataset.motion}`; };
label();
toggle.hidden = false;
toggle.addEventListener("click", () => {
  root.dataset.motion = root.dataset.motion === "on" ? "off" : "on";
  localStorage.setItem("mcg-motion", root.dataset.motion);
  label();
});

currentUser().then((user) => {
  if (user) nav.querySelector("[data-account]").textContent = user.username;
}, () => {}); // the sign-in page reports connection problems; the menu just keeps saying "Sign in"
