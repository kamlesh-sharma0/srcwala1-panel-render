import { json, readJson, clean } from "../../../../lib/http.js";
import { requireAdmin } from "../../../../lib/auth.js";
import { generateCode, effectiveStatus, daysLeft, sqlNow } from "../../../../lib/keys.js";

export async function onRequestGet(context) {
  const { request, env } = context;
  const admin = await requireAdmin(context);
  if (!admin) return json({ error: "Admin access required" }, 403);

  const url = new URL(request.url);
  const q = clean(url.searchParams.get("q") || "", 40).toUpperCase();
  const status = clean(url.searchParams.get("status") || "", 20);
  const limit = Math.min(Number(url.searchParams.get("limit")) || 100, 500);

  let sql = `SELECT k.*, u.username AS redeemer,
               (SELECT COUNT(*) FROM devices d WHERE d.key_id = k.id) AS devices_used
             FROM keys k LEFT JOIN users u ON u.id = k.redeemed_by`;
  const where = [];
  const args = [];
  if (q) {
    where.push("k.code LIKE ?");
    args.push(`%${q}%`);
  }
  if (status) {
    where.push("k.status = ?");
    args.push(status);
  }
  if (where.length) sql += ` WHERE ${where.join(" AND ")}`;
  sql += " ORDER BY k.id DESC LIMIT ?";
  args.push(limit);

  const rows = await env.DB.prepare(sql).bind(...args).all();
  const keys = (rows.results || []).map((row) => ({
    ...row,
    status: effectiveStatus(row),
    devices_used: Number(row.devices_used) || 0,
    max_devices: Number(row.max_devices) || 1,
    days_left: daysLeft(row.expires_at),
  }));

  const stats = await env.DB.prepare(
    `SELECT
       COUNT(*) AS total,
       SUM(CASE WHEN status = 'unused' THEN 1 ELSE 0 END) AS unused,
       SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active,
       SUM(CASE WHEN status = 'revoked' THEN 1 ELSE 0 END) AS revoked
     FROM keys`
  ).first();

  const deviceCount = await env.DB.prepare("SELECT COUNT(*) AS n FROM devices").first();
  const userCount = await env.DB.prepare("SELECT COUNT(*) AS n FROM users").first();

  return json({
    keys,
    stats: {
      total: Number(stats?.total || 0),
      unused: Number(stats?.unused || 0),
      active: Number(stats?.active || 0),
      revoked: Number(stats?.revoked || 0),
      devices: Number(deviceCount?.n || 0),
      users: Number(userCount?.n || 0),
    },
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const admin = await requireAdmin(context);
  if (!admin) return json({ error: "Admin access required" }, 403);

  const body = await readJson(request);
  if (!body) return json({ error: "Invalid request body" }, 400);

  const count = Math.max(1, Math.min(Number(body.count) || 1, 200));
  const planLabel = clean(body.plan_label || "Standard", 40);
  const durationDays = Math.max(1, Math.min(Number(body.duration_days) || 30, 3650));
  const maxDevices = Math.max(1, Math.min(Number(body.max_devices) || 1, 20));
  const prefix = clean(body.prefix || "SW1", 6).toUpperCase().replace(/[^A-Z0-9]/g, "") || "SW1";

  const codes = new Set();
  while (codes.size < count) codes.add(generateCode(prefix));

  const now = sqlNow();
  const stmts = [...codes].map((code) =>
    env.DB.prepare(
      `INSERT INTO keys (code, plan_label, duration_days, max_devices, status, created_by, created_at)
       VALUES (?, ?, ?, ?, 'unused', ?, ?)`
    ).bind(code, planLabel, durationDays, maxDevices, admin.id, now)
  );
  await env.DB.batch(stmts);

  await env.DB.prepare("INSERT INTO audit (actor_id, action, detail) VALUES (?, ?, ?)")
    .bind(admin.id, "generate_keys", `${count}x ${planLabel} / ${durationDays}d / ${maxDevices} devices`)
    .run();

  return json({ codes: [...codes], plan_label: planLabel, duration_days: durationDays, max_devices: maxDevices }, 201);
}
