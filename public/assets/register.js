import { api, toast, getMe, wireNav } from "./common.js";

const form = document.getElementById("registerForm");
const errBox = document.getElementById("err");
const btn = document.getElementById("submitBtn");

(async () => {
  try {
    const user = await getMe();
    if (user) location.replace("/dashboard.html");
  } catch {
    /* ignore */
  }
})();

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  errBox.textContent = "";
  const username = document.getElementById("username").value.trim();
  const password = document.getElementById("password").value;
  const confirm = document.getElementById("confirm").value;

  if (password !== confirm) {
    errBox.textContent = "Passwords match nahi kar rahe";
    return;
  }

  btn.disabled = true;
  btn.textContent = "CREATING ACCOUNT...";
  try {
    const { user } = await api("/api/auth/register", { method: "POST", body: { username, password } });
    wireNav(user);
    toast(
      user.role === "admin"
        ? "Account ready — tum admin ho. Dashboard kholo."
        : "Account ban gaya. Ab key redeem karo."
    );
    setTimeout(() => location.replace("/dashboard.html"), 350);
  } catch (err) {
    errBox.textContent = err.message;
    btn.disabled = false;
    btn.textContent = "CREATE ACCOUNT";
  }
});
