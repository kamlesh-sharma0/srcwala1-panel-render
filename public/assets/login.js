import { api, toast, getMe, wireNav } from "./common.js";

const form = document.getElementById("loginForm");
const errBox = document.getElementById("err");
const btn = document.getElementById("submitBtn");

function params() {
  return new URLSearchParams(location.search);
}

(async () => {
  try {
    const user = await getMe();
    if (user) {
      location.replace(params().get("next") || "/dashboard.html");
      return;
    }
  } catch {
    /* ignore */
  }
})();

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  errBox.textContent = "";
  btn.disabled = true;
  btn.textContent = "AUTHENTICATING...";
  try {
    const username = document.getElementById("username").value.trim();
    const password = document.getElementById("password").value;
    const { user } = await api("/api/auth/login", { method: "POST", body: { username, password } });
    wireNav(user);
    toast(`Welcome back, ${user.username}`);
    const next = params().get("next");
    setTimeout(() => location.replace(next && next.startsWith("/") ? next : "/dashboard.html"), 250);
  } catch (err) {
    errBox.textContent = err.message;
    btn.disabled = false;
    btn.textContent = "LOGIN";
  }
});
