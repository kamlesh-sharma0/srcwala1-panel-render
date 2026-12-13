import { json } from "../../../lib/http.js";
import { currentUser } from "../../../lib/auth.js";
import { effectiveStatus, daysLeft } from "../../../lib/keys.js";

export async function onRequestGet(context) {
  const { env } = context;
  const user = await currentUser(context);
  if (!user) return json({ error: "Pehle login karo" }, 401);

  const rows = await env.DB.prepare(
    `SELECT k.*, (SELECT COUNT(*) FROM devices d WHERE d.key_id = k.id) AS devices_used
     FROM keys k WHERE k.redeemed_by = ? ORDER BY k.id DESC`
  )
    .bind(user.id)
    .all();

  const keys = [];
  for (const row of rows.results || []) {
    const devices = await env.DB.prepare(
      "SELECT device_id, model, first_seen, last_seen FROM devices WHERE key_id = ? ORDER BY id ASC"
    )
      .bind(row.id)
      .all();
    keys.push({
      id: row.id,
      code: row.code,
      plan_label: row.plan_label,
      status: effectiveStatus(row),
      max_devices: Number(row.max_devices) || 1,
      devices_used: Number(row.devices_used) || 0,
      expires_at: row.expires_at,
      days_left: daysLeft(row.expires_at),
      devices: devices.results || [],
    });
  }

  return json({ keys });
}
