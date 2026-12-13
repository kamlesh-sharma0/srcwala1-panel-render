import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dir = path.join(ROOT, "data");
mkdirSync(dir, { recursive: true });

const dbPath = path.join(dir, "panel.db");
const db = new DatabaseSync(dbPath);
db.exec(readFileSync(path.join(ROOT, "schema.sql"), "utf8"));
db.close();

console.log(`DB ready → ${dbPath}`);
