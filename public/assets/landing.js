import { api, getMe, wireNav, toast } from "./common.js";

// ---- matrix rain ----
const canvas = document.getElementById("matrix");
if (canvas) {
  const ctx = canvas.getContext("2d");
  const chars = "01アイウエオカキクケコサシスセソABCDEF#$%&*+<>";
  let columns = 0;
  let drops = [];
  let w = 0;
  let h = 0;

  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    w = canvas.width = rect.width;
    h = canvas.height = rect.height;
    columns = Math.floor(w / 16);
    drops = Array.from({ length: columns }, () => Math.random() * -40);
  }

  function frame() {
    ctx.fillStyle = "rgba(5, 8, 7, 0.08)";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#00ff88";
    ctx.font = "13px monospace";
    for (let i = 0; i < drops.length; i++) {
      const ch = chars[Math.floor(Math.random() * chars.length)];
      ctx.fillText(ch, i * 16, drops[i] * 16);
      if (drops[i] * 16 > h && Math.random() > 0.975) drops[i] = 0;
      drops[i]++;
    }
  }

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!reduced) {
    resize();
    window.addEventListener("resize", resize);
    setInterval(frame, 55);
  }
}

// ---- session + live stats ----
(async () => {
  try {
    const me = await getMe();
    if (me) {
      wireNav(me);
      const loginLink = document.getElementById("navAuth");
      if (loginLink) {
        loginLink.innerHTML = `<a href="/dashboard.html">DASHBOARD</a>`;
      }
    }
  } catch {
    /* ignore */
  }

  try {
    const s = await api("/api/stats");
    document.getElementById("liveKeys").textContent = s.active_keys ?? 0;
    document.getElementById("liveDevices").textContent = s.devices ?? 0;
    document.getElementById("liveUsers").textContent = s.users ?? 0;
  } catch {
    /* ignore */
  }
})();

const sampleBtn = document.getElementById("sampleVerify");
if (sampleBtn) {
  sampleBtn.addEventListener("click", () => toast("Demo — mod integration ke liye /api/verify use karo", "warn"));
}
