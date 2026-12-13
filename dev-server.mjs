// Local dev server — Cloudflare Pages Functions + D1 jaisa chalata hai (zero deps)
// Usage: node dev-server.mjs   →  http://localhost:8788

import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, "public");
const FUNCTIONS = path.join(ROOT, "functions");
const DB_PATH = path.join(ROOT, "data", "panel.db");
const PORT = Number(process.env.PORT || 8788);

// ---------- minimal D1 adapter over node:sqlite ----------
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
    const row = this.db.prepare(this.sql).get(...this.args);
    return row ?? null;
  }
  async all() {
    return { results: this.db.prepare(this.sql).all(...this.args), success: true };
  }
  async run() {
    const r = this.db.prepare(this.sql).run(...this.args);
    return {
      success: true,
      meta: {
        changes: Number(r.changes ?? 0),
        last_row_id: Number(r.lastInsertRowid ?? 0),
      },
    };
  }
}

class FakeD1 {
  constructor(file) {
    this.db = new DatabaseSync(file);
  }
  prepare(sql) {
    return new Statement(this.db, sql);
  }
  async batch(stmts) {
    const out = [];
    for (const s of stmts) out.push(await s.run());
    return out;
  }
  async exec(sql) {
    this.db.exec(sql);
    return { success: true };
  }
}

const env = {
  DB: new FakeD1(DB_PATH),
  SESSION_SECRET: process.env.SESSION_SECRET || "dev-secret-srcwala1-change-me",
  ADMIN_USERNAME: process.env.ADMIN_USERNAME || "srcwala",
};

// ---------- routing ----------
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

    // dynamic [param].js
    try {
      const entries = await (await import("node:fs/promises")).readdir(dir);
      const dyn = entries.find((e) => /^\[.+\]\.js$/.test(e));
      if (dyn && isLast) {
        const name = dyn.slice(1, -4);
        params[name] = seg;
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

  // /api/admin/keys → functions/api/admin/keys/index.js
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
  let rel = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.join(PUBLIC, path.normalize(rel));
  if (!filePath.startsWith(PUBLIC)) {
    res.writeHead(403).end("Forbidden");
    return;
  }
  try {
    const s = await stat(filePath);
    if (s.isDirectory()) {
      const idx = path.join(filePath, "index.html");
      const body = await readFile(idx);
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

  if (!pathname.startsWith("/api/")) {
    return serveStatic(pathname, res);
  }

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

    const request = new Request(url.href, {
      method: req.method,
      headers,
      body,
    });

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
      JSON.stringify({ error: "Local dev server error", detail: String(err?.message || err) })
    );
  }
});

server.listen(PORT, () => {
  console.log(`\n  srcwala1 panel dev server → http://localhost:${PORT}`);
  console.log(`  db: ${DB_PATH}\n`);
});
