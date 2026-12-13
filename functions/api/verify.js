import { json, readJson, clean, clientIp } from "../../lib/http.js";
import { normalizeCode, isValidCode, effectiveStatus, daysLeft, sqlNow } from "../../lib/keys.js";

// Mod is endpoint ko call karega: { key, device_id, model }
export async function onRequestPost(context) {
  const { request, env } = context;
  const body = await readJson(request);
  if (!body) return json({ valid: false, reason: "BAD_REQUEST" }, 400);

  const code = normalizeCode(body.key);
  const deviceId = clean(body.device_id, 128);
  const model = clean(body.model, 64);

  if (!isValidCode(code)) return json({ valid: false, reason: "BAD_KEY_FORMAT" }, 400);
  if (!deviceId) return json({ valid: false, reason: "MISSING_DEVICE_ID" }, 400);

  // basic throttle: 120 verify/min per IP
  const ip = clientIp(request);
  const hits = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ? AND ok = 2 AND created_at > datetime('now', '-1 minutes')"
  )
    .bind(ip)
    .first();
  if (Number(hits?.n || 0) > 120) return json({ valid: false, reason: "RATE_LIMITED" }, 429);
  await env.DB.prepare(
    "INSERT INTO login_attempts (username, ip, ok, created_at) VALUES ('verify', ?, 2, ?)"
  )
    .bind(ip, sqlNow())
    .run();

  const key = await env.DB.prepare("SELECT * FROM keys WHERE code = ?").bind(code).first();
  if (!key) return json({ valid: false, reason: "KEY_NOT_FOUND" }, 404);

  const status = effectiveStatus(key);
  if (status === "unused") return json({ valid: false, reason: "NOT_REDEEMED" }, 403);
  if (status === "revoked") return json({ valid: false, reason: "REVOKED" }, 403);
  if (status === "expired") return json({ valid: false, reason: "EXPIRED" }, 403);

  const devices = await env.DB.prepare("SELECT * FROM devices WHERE key_id = ?").bind(key.id).all();
  const list = devices.results || [];
  const existing = list.find((d) => d.device_id === deviceId);

  if (existing) {
    await env.DB.prepare("UPDATE devices SET last_seen = ? WHERE id = ?")
      .bind(sqlNow(), existing.id)
      .run();
  } else {
    const max = Number(key.max_devices) || 1;
    if (list.length >= max) {
      await env.DB.prepare("INSERT INTO audit (actor_id, action, detail) VALUES (?, ?, ?)")
        .bind(null, "verify_limit_block", `${code} from ${clientIp(request)}`)
        .run();
      return json(
        {
          valid: false,
          reason: "DEVICE_LIMIT",
          devices_used: list.length,
          max_devices: max,
        },
        403
      );
    }
    await env.DB.prepare(
      "INSERT INTO devices (key_id, device_id, model, first_seen, last_seen) VALUES (?, ?, ?, ?, ?)"
    )
      .bind(key.id, deviceId, model || null, sqlNow(), sqlNow())
      .run();
  }

  return json({
    valid: true,
    plan: key.plan_label,
    expires_at: key.expires_at,
    days_left: daysLeft(key.expires_at),
    devices_used: existing ? list.length : Math.min(list.length + 1, Number(key.max_devices) || 1),
    max_devices: Number(key.max_devices) || 1,
  });
}
