import { json } from "../../lib/http.js";
import { effectiveStatus } from "../../lib/keys.js";

// Public stats (sirf counts) — landing page ke liye
export async function onRequestGet(context) {
  const { env } = context;
  const keys = await env.DB.prepare(
    "SELECT status, expires_at FROM keys WHERE redeemed_by IS NOT NULL"
  ).all();
  const rows = keys.results || [];
  const active = rows.filter((r) => effectiveStatus(r) === "active").length;
  const devices = await env.DB.prepare("SELECT COUNT(*) AS n FROM devices").first();
  const users = await env.DB.prepare("SELECT COUNT(*) AS n FROM users").first();

  return json({
    active_keys: active,
    devices: Number(devices?.n || 0),
    users: Number(users?.n || 0),
  });
}
