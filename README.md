# SRCWALA1 PANEL

> ⚠️ 2026-12-20 se `kamlesh-vip` Render service is repo ki jagah `KAMLESH-VIP-PANEL-RENDER`
> (purana PHP panel) deploy kar raha hai — `https://kamlesh-vip.onrender.com` ab purana
> KAMLESH VIP PANEL dikhati hai. Ye repo/source abhi kahin live nahi hai (backup ke liye rakha hai).

BGMI license panel — username/password login, key redeem, device-limit (kitne phone pe chalegi),
expiry countdown, admin dashboard (bulk key generate, revoke, extend, device reset).

Stack: **Render + Node + Neon Postgres** (live) · Cloudflare Pages + D1 bhi supported · zero build step · dark hacker UI.

> Live (Render/Neon): `server.mjs` poori `functions/` + `lib/` ko bina badle chalata hai —
> sirf `env.DB` Cloudflare D1 ki jagah Neon (Postgres) se aata hai. Deploy details neeche section 2b me.

---

## 1. Local pe chalao (yeh machine)

```bash
node scripts/init-db.mjs   # pehli baar — SQLite file banao
node dev-server.mjs        # http://localhost:8788
```

Local demo accounts (dev DB me already hain):

| user | password | role |
|---|---|---|
| `srcwala` | `testpass123` | admin |
| `testuser` | `testpass123` | user |

Clean DB chahiye to `rm -rf data/` karke `node scripts/init-db.mjs` dobara chalao.
Phir pehla register karne wala account automatically **admin** banega.

> Note: is phone (Termux/Android arm64) pe `wrangler` nahi chalta — uska `workerd` binary
> Android support nahi karta. Isi liye local dev ke liye `dev-server.mjs` (Node built-in sqlite)
> use hota hai. Deploy ke liye neeche GitHub + Cloudflare Pages wala rasta use karo.

---

## 2. Deploy (free, browser se — koi CLI nahi)

### Step 1 — D1 database banao
1. Cloudflare dashboard → **Storage & Databases → D1 → Create** → naam `srcwala1-db`.
2. Database kholo → **Console** → `schema.sql` ka pura content paste karke run karo.
3. Database ID copy karo (Settings me), `wrangler.toml` ke `database_id` me paste karo.

### Step 2 — GitHub repo
```bash
git init && git add -A && git commit -m "srcwala1 panel"
# GitHub pe naya repo banao (private bhi chalega), phir:
git remote add origin https://github.com/<tum>/srcwala1-panel.git
git push -u origin main
```

### Step 3 — Pages project
1. Cloudflare dashboard → **Workers & Pages → Create → Pages → Connect to Git**.
2. Repo select karo. Build settings: **Framework: None**, build command khali,
   **Build output directory: `public`**.
3. Deploy hone ke baad: project → **Settings → Functions → D1 database bindings** →
   binding name **`DB`** → `srcwala1-db` select karo → save → **redeploy**.
4. **Settings → Variables and Secrets** me add karo:
   - `SESSION_SECRET` = lamba random string (secret type)
   - `ADMIN_USERNAME` = `srcwala` (optional, is naam wala account admin banega)

Site live: `https://srcwala1-panel.pages.dev`

> PC/laptop hai to CLI shortcut:
> `npx wrangler pages deploy public --project-name srcwala1-panel`

### Step 4 — apna domain `srcwala1.pp.ua`
1. `nic.ua` pe free `.pp.ua` register karo (phone/Telegram `@ppuabot` verification).
2. Cloudflare Pages → **Custom domains → Set up a domain** → `srcwala1.pp.ua`.
3. nic.ua panel me jo CNAME/NS diye jayen, wahi set karo. HTTPS auto ho jayega.

⚠️ pp.ua terms commercial use allow nahi karte aur WHOIS public hota hai — paid keys bechne ke
liye apna `.xyz`/`.com` lena better hai (~$1-2 first year).

---

## 2b. Render + Neon (production deploy)

Source: GitHub `kamlesh-sharma0/srcwala1-panel-render` · Render web service `kamlesh-vip` ·
Neon project `spring-frog-34382960` (Singapore, branch `main`) · live: **https://kamlesh-vip.onrender.com** · Render service `srv-dcjq0uc0916s73bmmuqg`.

> `kamlesh.onrender.com` globally taken tha — isliye `kamlesh-vip.onrender.com` rakha gaya.
> agar apna custom domain chalana hai (`kamlesh.<apna-domain>.com`) to Render custom-domain
> settings me add karke DNS CNAME set karo.

Server `server.mjs` = Node HTTP + `pg` pool. Ye existing Pages Functions ko D1-style `env.DB`
deti hai (SQL `?` → `$n`, `COLLATE NOCASE` → `lower()`, `datetime('now', ...)` → `now() + interval`).
Function/lib code same hi hai — local dev (SQLite) aur production (Neon) dono chalte hain.

```
npm install
DATABASE_URL="postgres://...neon.tech/neondb?sslmode=require" npm run db:neon   # pehli baar
DATABASE_URL="..." SESSION_SECRET="<random>" npm start                          # local: :10000
```

Render service settings (API se banaya gaya tha):

| Setting | Value |
|---|---|
| Runtime / plan / region | Node · free · Singapore |
| Build command | `npm install --omit=dev` |
| Start command | `node server.mjs` |
| Health check | `/api/health` |
| Env vars | `DATABASE_URL` (Neon pooled URI), `SESSION_SECRET`, `ADMIN_USERNAME=srcwala` |

Render auto-deploy kabhi-kabhi nahi uthata — isliye push ke baad manual trigger karo:
`POST https://api.render.com/v1/services/<serviceId>/deploys` body `{"clearCache":"clear"}`
(Authorization: Bearer `<Render API key>`). Schema sirf pehli baar `db:neon` se daala —
baaki pushes me DB touch nahi karna (data bacha rehta hai).

## 3. Mod integration

Mod start hone par ek hi call karni hai:

```
POST https://kamlesh-vip.onrender.com/api/verify
Content-Type: application/json

{ "key": "SW1-ABCD-EFGH-JKLM", "device_id": "<unique device id>", "model": "Pixel 7" }
```

Success:
```json
{ "valid": true, "plan": "Standard", "days_left": 30, "devices_used": 1, "max_devices": 3 }
```

Failure (`403`): `{"valid": false, "reason": "DEVICE_LIMIT" | "EXPIRED" | "REVOKED" | "NOT_REDEEMED"}`

`device_id` ko phone pe stable rakho (Android ID / apna generated UUID jo app data me save ho).
Wahi ID dobara aayi → valid. Naya ID + limit full → block.

C++ (libcurl) example:

```cpp
std::string body = R"({"key":")" + key + R"(","device_id":")" + deviceId + R"("})";
// POST https://.../api/verify  →  response JSON me "valid":true check karo
```

---

## 4. API summary

| Method | Path | Auth | Kaam |
|---|---|---|---|
| POST | `/api/auth/register` | — | account banao (pehla = admin) |
| POST | `/api/auth/login` | — | login (cookie session) |
| POST | `/api/auth/logout` | user | logout |
| GET | `/api/auth/me` | — | current user |
| POST | `/api/keys/redeem` | user | key redeem |
| GET | `/api/keys/mine` | user | meri keys + devices + days left |
| POST | `/api/verify` | — | mod key/device check |
| POST | `/api/admin/keys` | admin | bulk generate |
| GET | `/api/admin/keys?q=&status=` | admin | list + stats |
| PATCH | `/api/admin/keys/:id` | admin | `revoke`/`unrevoke`/`extend`/`reset_devices`/`delete` |
| GET | `/api/admin/users` | admin | users list |
| GET | `/api/stats` | — | public counts (landing) |

### DB tables
`users`, `keys`, `devices`, `audit`, `login_attempts` — schema `schema.sql` me.

---

## 5. Security notes

- Password: PBKDF2-SHA256 (150k iterations), per-user salt.
- Session: HS256 JWT, HttpOnly + SameSite=Strict cookie, 7 din.
- Login throttle: 10 galat attempts / 10 min per IP. Verify throttle: 120/min per IP.
- Admin endpoints har request pe role check karte hain.
- `SESSION_SECRET` production me zaroor set karo (warna default dev secret use hoga).
- Keys plaintext store hoti hain (dashboard pe dikhane ke liye) — DB access tight rakho.
