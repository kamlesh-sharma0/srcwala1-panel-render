import { json, readJson, clean, clientIp } from "../../../lib/http.js";
import { verifyPassword, signSession, sessionCookie } from "../../../lib/auth.js";
import { sqlNow } from "../../../lib/keys.js";

const MAX_FAILS = 10;
const WINDOW_MIN = 10;

export async function onRequestPost(context) {
  const { request, env } = context;
  const ip = clientIp(request);
  const body = await readJson(request);
  if (!body) return json({ error: "Invalid request body" }, 400);

  const username = clean(body.username, 24);
  const password = String(body.password ?? "");
  if (!username || !password) return json({ error: "Username aur password dono chahiye" }, 400);

  const failsRow = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ? AND ok = 0 AND created_at > datetime('now', ?)"
  )
    .bind(ip, `-${WINDOW_MIN} minutes`)
    .first();
  if (Number(failsRow?.n || 0) >= MAX_FAILS) {
    return json({ error: "Bahut zyada galat attempts. 10 minute baad try karo." }, 429);
  }

  const user = await env.DB.prepare(
    "SELECT id, username, pass_hash, role FROM users WHERE username = ? COLLATE NOCASE"
  )
    .bind(username)
    .first();

  const ok = user ? await verifyPassword(password, user.pass_hash) : false;

  await env.DB.prepare(
    "INSERT INTO login_attempts (username, ip, ok, created_at) VALUES (?, ?, ?, ?)"
  )
    .bind(username, ip, ok ? 1 : 0, sqlNow())
    .run();

  if (!ok) return json({ error: "Username ya password galat hai" }, 401);

  const token = await signSession(user, env);
  return json(
    { user: { id: user.id, username: user.username, role: user.role } },
    200,
    { "Set-Cookie": sessionCookie(token) }
  );
}
