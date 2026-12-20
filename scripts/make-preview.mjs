// Chat preview banata hai (self-contained HTML, inline CSS + fake data)
// node scripts/make-preview.mjs

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const css = readFileSync(path.join(ROOT, "public/assets/theme.css"), "utf8");
const outDir = path.join(ROOT, "preview");
mkdirSync(outDir, { recursive: true });

const matrix = `
const c=document.getElementById("matrix");
if(c){const x=c.getContext("2d"),ch="01アイウエオカキクケコサシスセソABCDEF#$%&*+<>";let w,h,cols,drops;
const rs=()=>{const r=c.parentElement.getBoundingClientRect();w=c.width=r.width;h=c.height=r.height;cols=Math.floor(w/16);drops=Array.from({length:cols},()=>Math.random()*-40)};
const fr=()=>{x.fillStyle="rgba(5,8,7,0.08)";x.fillRect(0,0,w,h);x.fillStyle="#00ff88";x.font="13px monospace";
for(let i=0;i<drops.length;i++){x.fillText(ch[Math.floor(Math.random()*ch.length)],i*16,drops[i]*16);if(drops[i]*16>h&&Math.random()>0.975)drops[i]=0;drops[i]++}};
rs();addEventListener("resize",rs);setInterval(fr,55)}
`;

// ---------- landing ----------
let landing = readFileSync(path.join(ROOT, "public/index.html"), "utf8");
landing = landing
  .replace('<link rel="stylesheet" href="/assets/theme.css" />', `<style>${css}</style>`)
  .replace('<script type="module" src="/assets/landing.js"></script>', "")
  .replace('<link rel="icon" href="/favicon.svg" type="image/svg+xml" />', "")
  .replaceAll('href="/login.html"', 'href="#"')
  .replaceAll('href="/register.html"', 'href="#"')
  .replace('id="liveKeys">—', 'id="liveKeys">12')
  .replace('id="liveDevices">—', 'id="liveDevices">34')
  .replace('id="liveUsers">—', 'id="liveUsers">21')
  .replace("</body>", `<script>${matrix}</script></body>`);

writeFileSync(path.join(outDir, "landing.html"), landing);

// ---------- dashboard ----------
const nav = `
<nav class="nav">
  <a class="brand" href="#"><span class="dot"></span>SRC<span>WALA1</span></a>
  <div class="nav-links">
    <a href="#">DASHBOARD</a><a href="#">ADMIN</a>
    <span class="nav-user"><b>testuser</b></span>
    <a href="#" class="btn btn-sm">LOGOUT</a>
  </div>
</nav>`;

const dashboard = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Dashboard — SRCWALA1 Panel</title><style>${css}</style></head>
<body class="scanlines">
${nav}
<main class="page wrap">
  <div class="panel-head"><h2>// <span>MY</span> PANEL</h2><span class="muted" style="font-size:11px">LICENSE &amp; DEVICES</span></div>
  <div class="grid" style="gap:16px">
    <div class="card key-card glow">
      <div class="panel-head">
        <h2>/// LICENSE <span class="badge active">active</span></h2>
        <span class="muted" style="font-size:11px">Standard</span>
      </div>
      <div class="key-code"><span>SW1-Q5SJ-NT8H-HRY4</span><button class="btn btn-sm">COPY</button></div>
      <div class="key-meta">
        <div>EXPIRES<br><b>12 Jan 27</b></div>
        <div>TIME LEFT<br><b>30 din</b></div>
        <div>PHONES<br><b>2 / 3</b></div>
        <div>PLAN<br><b>Standard</b></div>
      </div>
      <div class="device-dots"><i class="on"></i><i class="on"></i><i></i></div>
      <ul class="device-list">
        <li><span>DEVICE 1 · Pixel 7</span><span>a1b2c3d4e5… · 13 Dec, 10:12</span></li>
        <li><span>DEVICE 2 · SM-G991B</span><span>f6g7h8i9j0… · 13 Dec, 10:40</span></li>
      </ul>
    </div>
  </div>
  <div class="card" style="margin-top:16px">
    <h3>Mod se verify</h3>
    <p>Mod ke andar ye call add karo — <span class="kbd">POST /api/verify</span> with <span class="kbd">key</span> + <span class="kbd">device_id</span>.</p>
    <p class="hint" style="margin-top:8px">Response me <b style="color:var(--green)">valid: true</b> aaya to mod chalu, warna access deny.</p>
  </div>
</main></body></html>`;

writeFileSync(path.join(outDir, "dashboard.html"), dashboard);

// ---------- admin ----------
const admin = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Admin — SRCWALA1 Panel</title><style>${css}</style></head>
<body class="scanlines">
<nav class="nav">
  <a class="brand" href="#"><span class="dot"></span>SRC<span>WALA1</span></a>
  <div class="nav-links"><a href="#">DASHBOARD</a><a href="#">ADMIN</a><span class="nav-user"><b>srcwala</b> // admin</span><a href="#" class="btn btn-sm">LOGOUT</a></div>
</nav>
<main class="page wrap">
  <div class="panel-head"><h2>// <span>ADMIN</span> CONTROL</h2><span class="muted" style="font-size:11px">operator: srcwala</span></div>
  <div class="grid grid-3" style="margin-bottom:18px">
    <div class="card stat"><div class="num">24</div><div class="lbl">Total Keys</div></div>
    <div class="card stat"><div class="num">12</div><div class="lbl">Active</div></div>
    <div class="card stat"><div class="num">9</div><div class="lbl">Unused</div></div>
    <div class="card stat"><div class="num">3</div><div class="lbl">Revoked</div></div>
    <div class="card stat"><div class="num">34</div><div class="lbl">Devices</div></div>
    <div class="card stat"><div class="num">21</div><div class="lbl">Users</div></div>
  </div>
  <div class="panel">
    <div class="panel-head"><h2>// <span>KEYS</span></h2>
      <div class="actions"><input class="input" placeholder="search code…" style="width:180px"><select class="input" style="width:150px"><option>All status</option></select></div>
    </div>
    <div class="table-wrap"><table>
      <thead><tr><th>Code</th><th>Status</th><th>User</th><th>Devices</th><th>Expires</th><th>Actions</th></tr></thead>
      <tbody>
        <tr><td><span class="code">SW1-Q5SJ-NT8H-HRY4</span><br><span class="muted" style="font-size:10px">30d · 13 Dec 26</span></td><td><span class="badge active">active</span></td><td><span class="muted">@</span>testuser</td><td>2 / 3</td><td>12 Jan 27<br><span class="muted" style="font-size:10px">30d left</span></td>
          <td><div class="actions"><button class="btn btn-sm">COPY</button><button class="btn btn-sm btn-danger">REVOKE</button><button class="btn btn-sm">+7d</button><button class="btn btn-sm">+30d</button><button class="btn btn-sm">RESET DEV</button></div></td></tr>
        <tr><td><span class="code">SW1-Q5E3-GAD9-7NRN</span><br><span class="muted" style="font-size:10px">30d · 13 Dec 26</span></td><td><span class="badge unused">unused</span></td><td><span class="muted">—</span></td><td>0 / 1</td><td><span class="muted">—</span></td>
          <td><div class="actions"><button class="btn btn-sm">COPY</button><button class="btn btn-sm btn-danger">REVOKE</button><button class="btn btn-sm">+7d</button><button class="btn btn-sm">+30d</button></div></td></tr>
        <tr><td><span class="code">SW1-8KLM-P2QR-X4TZ</span><br><span class="muted" style="font-size:10px">7d · 10 Dec 26</span></td><td><span class="badge revoked">revoked</span></td><td><span class="muted">@</span>ravi</td><td>1 / 2</td><td>17 Dec 26</td>
          <td><div class="actions"><button class="btn btn-sm">RESTORE</button><button class="btn btn-sm">RESET DEV</button></div></td></tr>
      </tbody>
    </table></div>
  </div>
</main></body></html>`;

writeFileSync(path.join(outDir, "admin.html"), admin);
console.log("preview ready →", outDir);
