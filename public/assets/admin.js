import {
  api,
  guard,
  wireNav,
  toast,
  copyText,
  shortDate,
  fmtDate,
  statusBadge,
} from "./common.js";

let state = {
  q: "",
  status: "",
  keys: [],
  stats: {},
  users: [],
};

const $ = (id) => document.getElementById(id);

function renderStats(s = {}) {
  $("statTotal").textContent = s.total ?? 0;
  $("statActive").textContent = s.active ?? 0;
  $("statUnused").textContent = s.unused ?? 0;
  $("statRevoked").textContent = s.revoked ?? 0;
  $("statDevices").textContent = s.devices ?? 0;
  $("statUsers").textContent = s.users ?? 0;
}

function renderKeys() {
  const wrap = $("keysTable");
  if (!state.keys.length) {
    wrap.innerHTML = '<div class="empty">Koi key nahi mili. Upar se generate karo.</div>';
    return;
  }
  wrap.innerHTML = `
  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>Code</th><th>Status</th><th>User</th><th>Devices</th>
          <th>Expires</th><th>Plan</th><th>Actions</th>
        </tr>
      </thead>
      <tbody>
        ${state.keys
          .map(
            (k) => `
          <tr>
            <td><span class="code">${k.code}</span><br><span class="muted" style="font-size:10px">${k.duration_days}d · ${shortDate(k.created_at)}</span></td>
            <td>${statusBadge(k.status)}</td>
            <td>${k.redeemer ? `<span class="muted">@</span>${k.redeemer}` : '<span class="muted">—</span>'}</td>
            <td>${k.devices_used} / ${k.max_devices}</td>
            <td>${k.expires_at ? shortDate(k.expires_at) : '<span class="muted">—</span>'}${k.days_left != null && k.status === "active" ? `<br><span class="muted" style="font-size:10px">${k.days_left}d left</span>` : ""}</td>
            <td class="muted">${k.plan_label || "—"}</td>
            <td>
              <div class="actions">
                <button class="btn btn-sm" data-copy="${k.code}">COPY</button>
                ${
                  k.status === "revoked"
                    ? `<button class="btn btn-sm" data-action="unrevoke" data-id="${k.id}">RESTORE</button>`
                    : `<button class="btn btn-sm btn-danger" data-action="revoke" data-id="${k.id}">REVOKE</button>`
                }
                <button class="btn btn-sm" data-action="extend" data-days="7" data-id="${k.id}">+7d</button>
                <button class="btn btn-sm" data-action="extend" data-days="30" data-id="${k.id}">+30d</button>
                <button class="btn btn-sm" data-action="reset_devices" data-id="${k.id}">RESET DEV</button>
                <button class="btn btn-sm btn-danger" data-action="delete" data-id="${k.id}">DEL</button>
              </div>
            </td>
          </tr>`
          )
          .join("")}
      </tbody>
    </table>
  </div>`;
}

function renderUsers() {
  const wrap = $("usersTable");
  if (!state.users.length) {
    wrap.innerHTML = '<div class="empty">Koi user nahi.</div>';
    return;
  }
  wrap.innerHTML = `
  <div class="table-wrap">
    <table>
      <thead><tr><th>ID</th><th>Username</th><th>Role</th><th>Keys</th><th>Joined</th></tr></thead>
      <tbody>
        ${state.users
          .map(
            (u) => `<tr>
              <td class="muted">#${u.id}</td>
              <td>${u.username}</td>
              <td>${u.role === "admin" ? '<span class="badge active">admin</span>' : '<span class="muted">user</span>'}</td>
              <td>${u.keys_owned}</td>
              <td class="muted">${shortDate(u.created_at)}</td>
            </tr>`
          )
          .join("")}
      </tbody>
    </table>
  </div>`;
}

async function loadKeys() {
  const qs = new URLSearchParams();
  if (state.q) qs.set("q", state.q);
  if (state.status) qs.set("status", state.status);
  const res = await api(`/api/admin/keys?${qs.toString()}`);
  state.keys = res.keys || [];
  state.stats = res.stats || {};
  renderStats(state.stats);
  renderKeys();
}

async function loadUsers() {
  const res = await api("/api/admin/users");
  state.users = res.users || [];
  renderUsers();
}

async function refresh() {
  try {
    await Promise.all([loadKeys(), loadUsers()]);
  } catch (err) {
    toast(err.message, "err");
  }
}

// ---- generate ----
$("genForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $("genBtn");
  btn.disabled = true;
  btn.textContent = "GENERATING...";
  try {
    const payload = {
      count: Number($("genCount").value) || 1,
      plan_label: $("genPlan").value.trim() || "Standard",
      duration_days: Number($("genDays").value) || 30,
      max_devices: Number($("genDevices").value) || 1,
      prefix: $("genPrefix").value.trim() || "SW1",
    };
    const res = await api("/api/admin/keys", { method: "POST", body: payload });
    showCodes(res.codes, payload);
    toast(`${res.codes.length} key(s) generate ho gayi`);
    await refresh();
  } catch (err) {
    toast(err.message, "err");
  } finally {
    btn.disabled = false;
    btn.textContent = "GENERATE KEYS";
  }
});

function showCodes(codes, payload) {
  $("codeOut").hidden = false;
  $("codeOutTitle").textContent = `${codes.length} NEW KEY(S) — ${payload.plan_label} · ${payload.duration_days}d · ${payload.max_devices} phone(s)`;
  $("codeOutBody").innerHTML = codes
    .map(
      (c) => `<div class="copy-row" style="margin-bottom:6px">
        <span class="code" style="flex:1">${c}</span>
        <button class="btn btn-sm" data-copy="${c}">COPY</button>
      </div>`
    )
    .join("");
  $("copyAllBtn").onclick = async () => {
    const ok = await copyText(codes.join("\n"));
    toast(ok ? "Saari keys copy ho gayi" : "Copy fail", ok ? "ok" : "err");
  };
}

// ---- table actions ----
document.addEventListener("click", async (e) => {
  const copyBtn = e.target.closest("[data-copy]");
  if (copyBtn) {
    const ok = await copyText(copyBtn.dataset.copy);
    toast(ok ? "Copied" : "Copy fail", ok ? "ok" : "err");
    return;
  }

  const btn = e.target.closest("[data-action]");
  if (!btn) return;
  const { action, id, days } = btn.dataset;
  if (action === "delete" && !confirm("Ye key permanently delete karni hai?")) return;

  btn.disabled = true;
  try {
    await api(`/api/admin/keys/${id}`, {
      method: "PATCH",
      body: { action, days: days ? Number(days) : undefined },
    });
    toast(
      action === "delete"
        ? "Key delete ho gayi"
        : action === "revoke"
          ? "Key revoke ho gayi"
          : action === "reset_devices"
            ? "Devices reset ho gaye"
            : "Update ho gaya"
    );
    await loadKeys();
  } catch (err) {
    toast(err.message, "err");
    btn.disabled = false;
  }
});

// ---- filters ----
let timer = null;
$("searchInput").addEventListener("input", (e) => {
  state.q = e.target.value.trim();
  clearTimeout(timer);
  timer = setTimeout(() => loadKeys().catch((err) => toast(err.message, "err")), 280);
});
$("statusFilter").addEventListener("change", (e) => {
  state.status = e.target.value;
  loadKeys().catch((err) => toast(err.message, "err"));
});

(async () => {
  const me = await guard({ admin: true });
  wireNav(me);
  $("adminName").textContent = me.username;
  await refresh();
})();
