import { currentUser } from "./api.js";

currentUser().then((user) => {
  if (user) document.querySelector("[data-account]").textContent = user.username;
}, () => {}); // the sign-in page reports connection problems; the menu just keeps saying "Sign in"
