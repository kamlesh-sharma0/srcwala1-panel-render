// Shared frontend helpers

export async function api(path, { method = "GET", body } = {}) {
  const res = await fetch(path, {
    method,
    credentials: "same-origin",
    headers: body ? { "content-type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* ignore */
  }
  if (!res.ok) {
    const err = new Error(data?.error || data?.reason || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

let toastWrap = null;
export function toast(message, type = "ok", ms = 3200) {
  if (!toastWrap) {
    toastWrap = document.createElement("div");
    toastWrap.className = "toast-wrap";
    document.body.appendChild(toastWrap);
  }
  const el = document.createElement("div");
  el.className = `toast ${type === "ok" ? "" : type}`;
  el.textContent = message;
  toastWrap.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transition = "opacity .2s";
    setTimeout(() => el.remove(), 220);
  }, ms);
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

export function fmtDate(sqlDate) {
  if (!sqlDate) return "—";
  const d = new Date(String(sqlDate).replace(" ", "T") + "Z");
  if (Number.isNaN(d.getTime())) return sqlDate;
  return d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

export function shortDate(sqlDate) {
  if (!sqlDate) return "—";
  const d = new Date(String(sqlDate).replace(" ", "T") + "Z");
  if (Number.isNaN(d.getTime())) return sqlDate;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "2-digit" });
}

export async function getMe() {
  const { user } = await api("/api/auth/me");
  return user;
}

export async function guard({ admin = false, next = null } = {}) {
  const user = await getMe();
  const here = next || location.pathname + location.search;
  if (!user) {
    location.replace(`/login.html?next=${encodeURIComponent(here)}`);
    throw new Error("Not logged in");
  }
  if (admin && user.role !== "admin") {
    location.replace("/dashboard.html");
    throw new Error("Admin only");
  }
  return user;
}

export function wireNav(user) {
  const slot = document.getElementById("navUser");
  if (slot && user) {
    slot.innerHTML = `<b>${user.username}</b>${user.role === "admin" ? " // admin" : ""}`;
  }
  const out = document.getElementById("logoutBtn");
  if (out) {
    out.addEventListener("click", async (e) => {
      e.preventDefault();
      try {
        await api("/api/auth/logout", { method: "POST" });
      } catch {
        /* ignore */
      }
      location.href = "/index.html";
    });
  }
}

export function statusBadge(status) {
  const label = status === "active" ? "active" : status === "unused" ? "unused" : status;
  return `<span class="badge ${status}">${label}</span>`;
}

export function deviceDots(used, max) {
  let html = '<div class="device-dots" title="Phones used">';
  for (let i = 0; i < max; i++) html += `<i class="${i < used ? "on" : ""}"></i>`;
  html += "</div>";
  return html;
}
