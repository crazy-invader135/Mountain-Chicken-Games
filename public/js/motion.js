// Runs before the page draws. Animations follow the computer's setting until the player picks one in the sidebar.
document.documentElement.dataset.motion =
  localStorage.getItem("mcg-motion") ?? (matchMedia("(prefers-reduced-motion: reduce)").matches ? "off" : "on");
