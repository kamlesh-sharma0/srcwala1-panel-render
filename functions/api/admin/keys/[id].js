import { json, readJson } from "../../../../lib/http.js";
import { requireAdmin } from "../../../../lib/auth.js";
import { addDays, sqlNow, effectiveStatus, daysLeft } from "../../../../lib/keys.js";

export async function onRequestPatch(context) {
  const { request, env, params } = context;
  const admin = await requireAdmin(context);
  if (!admin) return json({ error: "Admin access required" }, 403);

  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) return json({ error: "Invalid key id" }, 400);

  const body = await readJson(request);
  if (!body) return json({ error: "Invalid request body" }, 400);

  const key = await env.DB.prepare("SELECT * FROM keys WHERE id = ?").bind(id).first();
  if (!key) return json({ error: "Key not found" }, 404);

  const action = String(body.action || "");
  let detail = "";

  if (action === "revoke") {
    await env.DB.prepare("UPDATE keys SET status = 'revoked' WHERE id = ?").bind(id).run();
    detail = `revoke ${key.code}`;
  } else if (action === "unrevoke") {
    const next = key.redeemed_by ? "active" : "unused";
    await env.DB.prepare("UPDATE keys SET status = ? WHERE id = ?").bind(next, id).run();
    detail = `unrevoke ${key.code}`;
  } else if (action === "extend") {
    const days = Math.max(1, Math.min(Number(body.days) || 30, 365));
    const now = Date.now();
    const current = key.expires_at
      ? new Date(String(key.expires_at).replace(" ", "T") + "Z").getTime()
      : 0;
    // expired key ko aaj se extend karo, warna current expiry se
    const base = current > now ? new Date(current) : new Date(now);
    const next = addDays(days, base);
    await env.DB.prepare("UPDATE keys SET expires_at = ? WHERE id = ?").bind(next, id).run();
    detail = `extend ${key.code} +${days}d`;
  } else if (action === "reset_devices") {
    await env.DB.prepare("DELETE FROM devices WHERE key_id = ?").bind(id).run();
    detail = `reset_devices ${key.code}`;
  } else if (action === "delete") {
    await env.DB.prepare("DELETE FROM devices WHERE key_id = ?").bind(id).run();
    await env.DB.prepare("DELETE FROM keys WHERE id = ?").bind(id).run();
    detail = `delete ${key.code}`;
    await env.DB.prepare("INSERT INTO audit (actor_id, action, detail) VALUES (?, ?, ?)")
      .bind(admin.id, "key_action", detail)
      .run();
    return json({ ok: true, deleted: true });
  } else {
    return json({ error: "Unknown action" }, 400);
  }

  await env.DB.prepare("INSERT INTO audit (actor_id, action, detail) VALUES (?, ?, ?)")
    .bind(admin.id, "key_action", detail)
    .run();

  const fresh = await env.DB.prepare(
    `SELECT k.*, (SELECT COUNT(*) FROM devices d WHERE d.key_id = k.id) AS devices_used
     FROM keys k WHERE k.id = ?`
  )
    .bind(id)
    .first();

  return json({
    ok: true,
    key: fresh
      ? {
          ...fresh,
          status: effectiveStatus(fresh),
          devices_used: Number(fresh.devices_used) || 0,
          max_devices: Number(fresh.max_devices) || 1,
          days_left: daysLeft(fresh.expires_at),
        }
      : null,
  });
}
