// The frog jumps once when you arrive at the site: not when you come back to Home from another page here.
const frog = document.querySelector(".frog");
const body = frog.querySelector("path");
const eye = frog.querySelector("circle");

// The same outline in two poses, point for point, so one can turn smoothly into the other.
// Each starts with x, y and then has six numbers per curve.
const SIT = [211,63, 207,53,194,46,181,43, 180,26,158,20,149,34, 146,38,143,40,139,41, 106,48,70,70,48,101, 30,104,12,120,12,141, 12,155,22,165,36,165, 61,165,87,165,112,165, 115.5,165,117.5,163,117.6,160.5, 117.8,158.5,116,156.5,113,155, 116,153.5,116.8,151,115.8,149, 114.8,147,112.5,145.5,109,146, 104,146.3,98,146.7,93,147, 106,142,116,134,123,124, 130,129,137,131,143,131, 144,138,145,144,146,151, 138,154,139,165,148,165, 161,165,173,165,186,165, 193,165,193,157,187,155, 192,151,188,145,182,146, 177,146.7,171,147.3,166,148, 164,134,164,120,168,107, 187,97,216,82,211,63];
const LEAP = [230,61, 226,52,215,47,203,45, 200,29,180,27,172,40, 169.4,40.2,166.7,40.6,164,41.1, 132.8,46.3,100.8,63.6,79,91, 65,97,51,108,41,122, 32,126,23,130,14,134, 11.7,135,9.3,136,7,137, 1,131,-8,135,-5,143, -13,144,-14,154,-6,156, -7,165,3,168,8,161, 15,166,23,160,20,153, 33,148,46,144,59,139, 73,135,85,129,93,122, 111,128,131,126,145,118, 152,124,160,129,167,135, 163,143,169,151,177,147, 179.5,150.5,183.3,151,186.3,149.6, 189.3,148.3,191.3,145,190,141, 199,140,199,130,191,128, 185,121,178,113,172,106, 174.8,105.2,178,104.1,181.3,102.9, 204.4,93.9,234.3,77.9,230,61];
const EYE = { sit: [166, 42], leap: [188, 45] };

const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * t * (t * (6 * t - 15) + 10); };

function pose(t) {
  const n = SIT.map((v, i) => mix(v, LEAP[i], t).toFixed(2));
  body.setAttribute("d", `M${n.slice(0, 2)}C${n.slice(2)}Z`);
  eye.setAttribute("cx", mix(EYE.sit[0], EYE.leap[0], t));
  eye.setAttribute("cy", mix(EYE.sit[1], EYE.leap[1], t));
}

// Seconds spent crouching, in the air, and settling after landing.
const CROUCH = 0.26, AIR = 0.62, SETTLE = 0.6;
const HEIGHT = 84;

function frame(t) {
  let y = 0, turn = 0, squash = 0;
  if (t < CROUCH) {
    squash = 0.15 * ease(t / CROUCH);
  } else if (t < CROUCH + AIR) {
    const u = (t - CROUCH) / AIR;
    y = -4 * HEIGHT * u * (1 - u);
    turn = -9 * Math.sin(2 * Math.PI * u);
    squash = mix(0.15, 0, ease(u / 0.2)) - 0.05 * Math.sin(Math.PI * u) ** 2;
    pose(ease(u / 0.38) * (1 - ease((u - 0.56) / 0.44)));
  } else {
    pose(0);
    const s = t - CROUCH - AIR;
    squash = 0.22 * Math.sin(15 * s) * Math.exp(-8 * s) * (1 - ease(s / SETTLE));
  }
  frog.style.transform = `translateY(${y}px) rotate(${turn}deg) scale(${1 + squash * 0.6}, ${1 - squash})`;
}

function jump() {
  let t = 0, last;
  requestAnimationFrame(function step(now) {
    t += Math.min((now - (last ?? now)) / 1000, 1 / 30); // a slow moment pauses the jump instead of skipping part of it
    last = now;
    if (t < CROUCH + AIR + SETTLE) {
      frame(t);
      requestAnimationFrame(step);
    } else {
      frog.style.transform = "";
    }
  });
}

const reloaded = performance.getEntriesByType("navigation")[0]?.type === "reload";
const arrived = reloaded || !document.referrer.startsWith(location.origin + "/");
if (arrived && !matchMedia("(prefers-reduced-motion: reduce)").matches) setTimeout(jump, 450);
