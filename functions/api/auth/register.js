import { json, readJson, clean, clientIp } from "../../../lib/http.js";
import { hashPassword, signSession, sessionCookie } from "../../../lib/auth.js";
import { sqlNow } from "../../../lib/keys.js";

const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,24}$/;

export async function onRequestPost(context) {
  const { request, env } = context;
  const body = await readJson(request);
  if (!body) return json({ error: "Invalid request body" }, 400);

  const username = clean(body.username, 24);
  const password = String(body.password ?? "");

  if (!USERNAME_RE.test(username)) {
    return json({ error: "Username 3-24 chars, sirf letters, numbers, _ . - allowed" }, 400);
  }
  if (password.length < 6 || password.length > 100) {
    return json({ error: "Password kam se kam 6 characters ka hona chahiye" }, 400);
  }

  const exists = await env.DB.prepare("SELECT id FROM users WHERE username = ? COLLATE NOCASE")
    .bind(username)
    .first();
  if (exists) return json({ error: "Ye username already taken hai" }, 409);

  const total = await env.DB.prepare("SELECT COUNT(*) AS n FROM users").first();
  const isFirstUser = !total || Number(total.n) === 0;
  const isNamedAdmin =
    env.ADMIN_USERNAME && username.toLowerCase() === String(env.ADMIN_USERNAME).toLowerCase();
  const role = isFirstUser || isNamedAdmin ? "admin" : "user";

  const passHash = await hashPassword(password);
  const result = await env.DB.prepare(
    "INSERT INTO users (username, pass_hash, role, created_at) VALUES (?, ?, ?, ?)"
  )
    .bind(username, passHash, role, sqlNow())
    .run();

  const user = {
    id: result.meta?.last_row_id ?? null,
    username,
    role,
  };

  await env.DB.prepare("INSERT INTO audit (actor_id, action, detail) VALUES (?, ?, ?)")
    .bind(user.id, "register", `${username} (${role}) from ${clientIp(request)}`)
    .run();

  const token = await signSession(user, env);
  return json({ user }, 201, { "Set-Cookie": sessionCookie(token) });
}
