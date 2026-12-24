// The frog on the home page hops when you click it.
const frog = document.querySelector(".frog");
let hop = null;

function jump() {
  if (hop || document.documentElement.dataset.motion !== "on") return;
  frog.classList.add("air");
  hop = frog.animate(
    [
      { transform: "none", easing: "cubic-bezier(.2, .7, .4, 1)" },
      { transform: "translateY(-56px) rotate(-6deg)", easing: "cubic-bezier(.6, 0, .8, .3)" },
      { transform: "none" },
    ],
    { duration: 460 },
  );
  hop.onfinish = () => {
    hop = null;
    frog.classList.remove("air");
    frog.animate([{ transform: "scale(1.08, .86)" }, { transform: "none" }], { duration: 200, easing: "ease-out" });
  };
}

frog.addEventListener("click", jump);
