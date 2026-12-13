import { json } from "../../../lib/http.js";
import { requireAdmin } from "../../../lib/auth.js";

export async function onRequestGet(context) {
  const { env } = context;
  const admin = await requireAdmin(context);
  if (!admin) return json({ error: "Admin access required" }, 403);

  const rows = await env.DB.prepare(
    `SELECT u.id, u.username, u.role, u.created_at,
            (SELECT COUNT(*) FROM keys k WHERE k.redeemed_by = u.id) AS keys_owned
     FROM users u ORDER BY u.id ASC`
  ).all();

  return json({ users: rows.results || [] });
}
