// Key code generation + status helpers

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 0/O/1/I hata diye

function randomChunk(len = 4) {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  let out = "";
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length];
  return out;
}

export function generateCode(prefix = "SW1") {
  return `${prefix}-${randomChunk()}-${randomChunk()}-${randomChunk()}`;
}

export function normalizeCode(value) {
  return String(value || "").trim().toUpperCase();
}

export function isValidCode(value) {
  return /^[A-Z0-9]{2,6}(-[A-Z0-9]{3,6}){2,4}$/.test(normalizeCode(value));
}

// DB row se display status nikalo
export function effectiveStatus(row) {
  if (!row) return "missing";
  if (row.status === "revoked") return "revoked";
  if (row.status === "unused") return "unused";
  if (row.expires_at && new Date(String(row.expires_at).replace(" ", "T") + "Z").getTime() < Date.now()) {
    return "expired";
  }
  return "active";
}

export function daysLeft(expiresAt) {
  if (!expiresAt) return null;
  const ms = new Date(String(expiresAt).replace(" ", "T") + "Z").getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / 86400000));
}

export function addDays(days, from = new Date()) {
  return new Date(from.getTime() + days * 86400000).toISOString().slice(0, 19).replace("T", " ");
}

export function sqlNow() {
  return new Date().toISOString().slice(0, 19).replace("T", " ");
}
