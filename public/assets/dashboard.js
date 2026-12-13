import { api, guard, wireNav, toast, copyText, fmtDate, shortDate, statusBadge, deviceDots } from "./common.js";

let me = null;

const keysList = document.getElementById("keysList");
const redeemPanel = document.getElementById("redeemPanel");
const keysPanel = document.getElementById("keysPanel");
const redeemForm = document.getElementById("redeemForm");
const redeemErr = document.getElementById("redeemErr");

function daysText(k) {
  if (!k.expires_at) return "—";
  if (k.status === "expired") return "expired";
  return `${k.days_left} din`;
}

function renderKey(k) {
  const devices = k.devices || [];
  return `
  <div class="card key-card glow">
    <div class="panel-head">
      <h2>/// LICENSE ${statusBadge(k.status)}</h2>
      <span class="muted" style="font-size:11px">${k.plan_label || "Standard"}</span>
    </div>
    <div class="key-code">
      <span>${k.code}</span>
      <button class="btn btn-sm" data-copy="${k.code}">COPY</button>
    </div>
    <div class="key-meta">
      <div>EXPIRES<br><b>${shortDate(k.expires_at)}</b></div>
      <div>TIME LEFT<br><b>${daysText(k)}</b></div>
      <div>PHONES<br><b>${k.devices_used} / ${k.max_devices}</b></div>
      <div>PLAN<br><b>${k.plan_label || "Standard"}</b></div>
    </div>
    ${deviceDots(k.devices_used, k.max_devices)}
    ${
      devices.length
        ? `<ul class="device-list">
            ${devices
              .map(
                (d, i) =>
                  `<li><span>DEVICE ${i + 1} · ${d.model || "unknown"}</span><span>${d.device_id.slice(0, 10)}… · ${fmtDate(d.last_seen)}</span></li>`
              )
              .join("")}
          </ul>`
        : `<p class="hint">Abhi koi phone register nahi hua. Mod pehli baar chalane par device add hogi.</p>`
    }
  </div>`;
}

async function load() {
  keysList.innerHTML = '<div class="loading">scanning licenses…</div>';
  try {
    const { keys } = await api("/api/keys/mine");
    keysList.innerHTML = "";
    if (!keys.length) {
      keysPanel.hidden = true;
      redeemPanel.hidden = false;
      return;
    }
    keysPanel.hidden = false;
    redeemPanel.hidden = true;
    keysList.innerHTML = keys.map(renderKey).join("");
  } catch (err) {
    keysList.innerHTML = `<div class="empty">${err.message}</div>`;
  }
}

redeemForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  redeemErr.textContent = "";
  const code = document.getElementById("keyInput").value.trim().toUpperCase();
  if (!code) return;
  const btn = document.getElementById("redeemBtn");
  btn.disabled = true;
  btn.textContent = "CHECKING...";
  try {
    await api("/api/keys/redeem", { method: "POST", body: { code } });
    toast("Key redeem ho gayi 🔑");
    document.getElementById("keyInput").value = "";
    await load();
  } catch (err) {
    redeemErr.textContent = err.message;
  } finally {
    btn.disabled = false;
    btn.textContent = "REDEEM KEY";
  }
});

document.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-copy]");
  if (!btn) return;
  const ok = await copyText(btn.dataset.copy);
  toast(ok ? "Key copy ho gayi" : "Copy nahi hua — manually select karo", ok ? "ok" : "warn");
});

(async () => {
  me = await guard();
  wireNav(me);
  await load();
  setInterval(load, 60000);
})();
