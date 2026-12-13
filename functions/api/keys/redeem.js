import { json, readJson } from "../../../lib/http.js";
import { currentUser } from "../../../lib/auth.js";
import { normalizeCode, isValidCode, effectiveStatus, addDays, sqlNow } from "../../../lib/keys.js";

export async function onRequestPost(context) {
  const { request, env } = context;
  const user = await currentUser(context);
  if (!user) return json({ error: "Pehle login karo" }, 401);

  const body = await readJson(request);
  if (!body) return json({ error: "Invalid request body" }, 400);

  const code = normalizeCode(body.code);
  if (!isValidCode(code)) return json({ error: "Key format galat hai (example: SW1-ABCD-EFGH-JKLM)" }, 400);

  const key = await env.DB.prepare("SELECT * FROM keys WHERE code = ?").bind(code).first();
  if (!key) return json({ error: "Ye key exist nahi karti" }, 404);

  if (key.redeemed_by && key.redeemed_by !== user.id) {
    return json({ error: "Ye key kisi aur account pe already redeem ho chuki hai" }, 409);
  }
  if (key.status === "revoked") return json({ error: "Ye key revoke kar di gayi hai" }, 403);

  if (!key.redeemed_by) {
    const expiresAt = addDays(Number(key.duration_days) || 30);
    await env.DB.prepare(
      "UPDATE keys SET status = 'active', redeemed_by = ?, redeemed_at = ?, expires_at = ? WHERE id = ?"
    )
      .bind(user.id, sqlNow(), expiresAt, key.id)
      .run();
    await env.DB.prepare("INSERT INTO audit (actor_id, action, detail) VALUES (?, ?, ?)")
      .bind(user.id, "redeem", `${code}`)
      .run();
    key.redeemed_by = user.id;
    key.status = "active";
    key.expires_at = expiresAt;
  }

  return json({
    key: {
      code: key.code,
      plan_label: key.plan_label,
      status: effectiveStatus(key),
      expires_at: key.expires_at,
      max_devices: key.max_devices,
    },
  });
}
