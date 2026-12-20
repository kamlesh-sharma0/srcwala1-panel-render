// Render production server — Cloudflare Pages Functions + D1 ko Node + Neon (Postgres) pe chalata hai.
// Existing `functions/` aur `lib/` bilkul unchanged use hote hain; sirf `env.DB` Postgres se aata hai.
// Start: DATABASE_URL=... node server.mjs   (Render startCommand is "node server.mjs")

import http from "node:http";
import { readFile, stat, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import pg from "pg";

const { Pool } = pg;
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, "public");
const FUNCTIONS = path.join(ROOT, "functions");
const PORT = Number(process.env.PORT || 10000);

if (!process.env.DATABASE_URL) {
  console.error("FATAL: DATABASE_URL set nahi hai (Neon connection string chahiye).");
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  max: 5,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

// ---------- D1 -> Postgres adapter ----------
// Functions SQLite/D1 SQL likhte hain (? placeholders, COLLATE NOCASE, datetime('now', ...)).
// Yahan usi SQL ko Postgres ke liye translate kiya jata hai taaki function code na badle.

export function toPostgres(sql, args = []) {
  let out = "";
  let i = 0;
  let inString = false;

  for (let idx = 0; idx < sql.length; idx++) {
    const c = sql[idx];
    if (c === "'") {
      if (inString && sql[idx + 1] === "'") {
        out += "''";
        idx++;
        continue;
      }
      inString = !inString;
      out += c;
      continue;
    }
    if (!inString && c === "?") {
      out += `$${++i}`;
      continue;
    }
    out += c;
  }

  // username = ? COLLATE NOCASE  ->  lower(username) = lower($1)
  out = out.replace(
    /([a-zA-Z_][\w.]*)\s*=\s*\$(\d+)\s+COLLATE\s+NOCASE/gi,
    "lower($1) = lower($$$2)"
  );
  // datetime('now', ?)  ->  (now() + ($1::interval))   e.g. '-10 minutes'
  out = out.replace(/datetime\(\s*'now'\s*,\s*\$(\d+)\s*\)/gi, "(now() + ($$$1::interval))");
  // datetime('now', '-1 minutes')  ->  (now() + interval '-1 minutes')
  out = out.replace(/datetime\(\s*'now'\s*,\s*'([^']+)'\s*\)/gi, "(now() + interval '$1')");
  // datetime('now')  ->  now()
  out = out.replace(/datetime\(\s*'now'\s*\)/gi, "now()");
  // TEXT time column vs timestamp comparison => cast
  out = out.replace(
    /\b(created_at|first_seen|last_seen|redeemed_at|expires_at)\b\s*>\s*\(now\(\)/gi,
    "$1::timestamp > (now()"
  );

  return { text: out, values: args };
}

class Statement {
  constructor(db, sql, args = []) {
    this.db = db;
    this.sql = sql;
    this.args = args;
  }
  bind(...args) {
    return new Statement(this.db, this.sql, args);
  }
  async first() {
    const { text, values } = toPostgres(this.sql, this.args);
    const r = await this.db.query(text, values);
    return r.rows[0] ?? null;
  }
  async all() {
    const { text, values } = toPostgres(this.sql, this.args);
    const r = await this.db.query(text, values);
    return { results: r.rows, success: true };
  }
  async run() {
    const { text, values } = toPostgres(this.sql, this.args);
    const isInsert = /^\s*insert\b/i.test(this.sql);
    const finalText = isInsert && !/\breturning\b/i.test(text) ? `${text} RETURNING id` : text;
    const r = await this.db.query(finalText, values);
    return {
      success: true,
      meta: {
        changes: r.rowCount ?? 0,
        last_row_id: r.rows?.[0]?.id != null ? Number(r.rows[0].id) : 0,
      },
    };
  }
}

class PgD1 {
  constructor(db) {
    this.db = db;
  }
  prepare(sql) {
    return new Statement(this.db, sql);
  }
  async batch(stmts) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const out = [];
      for (const s of stmts) out.push(await new Statement(client, s.sql, s.args).run());
      await client.query("COMMIT");
      return out;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }
  async exec(sql) {
    await this.db.query(sql);
    return { success: true };
  }
}

const env = {
  DB: new PgD1(pool),
  SESSION_SECRET: process.env.SESSION_SECRET || "dev-only-insecure-secret-change-me",
  ADMIN_USERNAME: process.env.ADMIN_USERNAME || "srcwala",
};

// ---------- Pages Functions routing (same as dev-server.mjs) ----------
async function resolveFunction(pathname) {
  const segs = pathname.replace(/^\/+|\/+$/g, "").split("/");
  let dir = FUNCTIONS;
  const params = {};

  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    const isLast = i === segs.length - 1;
    const file = path.join(dir, `${seg}.js`);
    try {
      await stat(file);
      if (isLast) return { module: file, params };
    } catch {
      /* not a file */
    }

    try {
      const dyn = (await readdir(dir)).find((e) => /^\[.+\]\.js$/.test(e));
      if (dyn && isLast) {
        params[dyn.slice(1, -4)] = seg;
        return { module: path.join(dir, dyn), params };
      }
    } catch {
      /* ignore */
    }

    try {
      const s = await stat(path.join(dir, seg));
      if (s.isDirectory()) {
        dir = path.join(dir, seg);
        continue;
      }
    } catch {
      /* ignore */
    }
    return null;
  }

  try {
    const idx = path.join(dir, "index.js");
    await stat(idx);
    return { module: idx, params };
  } catch {
    return null;
  }
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};

async function serveStatic(pathname, res) {
  const rel = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.join(PUBLIC, path.normalize(rel));
  if (!filePath.startsWith(PUBLIC)) {
    res.writeHead(403).end("Forbidden");
    return;
  }
  try {
    const s = await stat(filePath);
    if (s.isDirectory()) {
      const body = await readFile(path.join(filePath, "index.html"));
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(body);
      return;
    }
    const body = await readFile(filePath);
    res
      .writeHead(200, {
        "content-type": MIME[path.extname(filePath)] || "application/octet-stream",
        "cache-control": "no-store",
      })
      .end(body);
  } catch {
    try {
      const body = await readFile(path.join(PUBLIC, "404.html"));
      res.writeHead(404, { "content-type": "text/html; charset=utf-8" }).end(body);
    } catch {
      res.writeHead(404).end("Not found");
    }
  }
}

async function readBody(req) {
  if (req.method === "GET" || req.method === "HEAD") return undefined;
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return chunks.length ? Buffer.concat(chunks) : undefined;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = url.pathname;

  if (pathname === "/api/health") {
    res.writeHead(200, { "content-type": "application/json; charset=utf-8" }).end('{"ok":true}');
    return;
  }
  if (!pathname.startsWith("/api/")) return serveStatic(pathname, res);

  const resolved = await resolveFunction(pathname);
  if (!resolved) {
    res.writeHead(404, { "content-type": "application/json" }).end('{"error":"Not found"}');
    return;
  }

  try {
    const mod = await import(`${pathToFileURL(resolved.module).href}?t=${Date.now()}`);
    const handler =
      mod[`onRequest${req.method[0]}${req.method.slice(1).toLowerCase()}`] || mod.onRequest;
    if (!handler) {
      res.writeHead(405, { "content-type": "application/json" }).end('{"error":"Method not allowed"}');
      return;
    }

    const body = await readBody(req);
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (Array.isArray(v)) v.forEach((x) => headers.append(k, x));
      else if (v != null) headers.set(k, v);
    }
    const request = new Request(url.href, { method: req.method, headers, body });

    const response = await handler({
      request,
      env,
      params: resolved.params,
      next: async () => new Response("Not found", { status: 404 }),
      data: {},
      waitUntil: () => {},
    });

    const outHeaders = {};
    for (const [k, v] of response.headers.entries()) {
      if (k.toLowerCase() === "set-cookie") continue;
      outHeaders[k] = v;
    }
    const cookies = response.headers.getSetCookie?.() || [];
    const buf = Buffer.from(await response.arrayBuffer());
    if (cookies.length) outHeaders["set-cookie"] = cookies;
    res.writeHead(response.status, outHeaders).end(buf);
  } catch (err) {
    console.error(`[api error] ${req.method} ${pathname}`, err);
    res.writeHead(500, { "content-type": "application/json" }).end(
      JSON.stringify({ error: "Server error", detail: String(err?.message || err) })
    );
  }
});

server.listen(PORT, () => {
  console.log(`srcwala1 panel (Render/Neon) → http://localhost:${PORT}`);
});
