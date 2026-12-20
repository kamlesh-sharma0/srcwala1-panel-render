// Neon (Postgres) me tables banao:  DATABASE_URL=... node scripts/init-neon.mjs

import pg from "pg";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL set nahi hai.");
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

try {
  const sql = await readFile(path.join(ROOT, "schema.postgres.sql"), "utf8");
  await pool.query(sql);
  console.log("Neon schema ready ✔");
} catch (err) {
  console.error("Schema fail:", err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
