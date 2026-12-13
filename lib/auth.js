// Auth: PBKDF2 password hashing + HS256 JWT sessions (Web Crypto, Workers + Node dono me)

const encoder = new TextEncoder();
const SESSION_COOKIE = "sw1_session";
const SESSION_TTL = 60 * 60 * 24 * 7; // 7 din

function b64(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function unb64(str) {
  const s = atob(str);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

function toB64Url(bytes) {
  return b64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64Url(str) {
  const pad = str.length % 4 ? "=".repeat(4 - (str.length % 4)) : "";
  return unb64(str.replace(/-/g, "+").replace(/_/g, "/") + pad);
}

// ---------- password ----------

const ITERATIONS = 150000;

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS },
    keyMaterial,
    256
  );
  return `pbkdf2$${ITERATIONS}$${b64(salt)}$${b64(new Uint8Array(bits))}`;
}

export async function verifyPassword(password, stored) {
  const parts = String(stored || "").split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iterations = Number(parts[1]);
  const salt = unb64(parts[2]);
  const expected = unb64(parts[3]);
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt, iterations },
      keyMaterial,
      expected.length * 8
    )
  );
  if (bits.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < bits.length; i++) diff |= bits[i] ^ expected[i];
  return diff === 0;
}

// ---------- JWT ----------

async function hmacKey(secret) {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export function sessionSecret(env) {
  return env.SESSION_SECRET || "dev-only-insecure-secret-change-me";
}

export async function signSession(user, env) {
  const now = Math.floor(Date.now() / 1000);
  const header = toB64Url(encoder.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const payload = toB64Url(
    encoder.encode(
      JSON.stringify({
        uid: user.id,
        username: user.username,
        role: user.role,
        iat: now,
        exp: now + SESSION_TTL,
      })
    )
  );
  const data = encoder.encode(`${header}.${payload}`);
  const sig = new Uint8Array(
    await crypto.subtle.sign("HMAC", await hmacKey(sessionSecret(env)), data)
  );
  return `${header}.${payload}.${toB64Url(sig)}`;
}

export async function verifySession(token, env) {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const data = encoder.encode(`${parts[0]}.${parts[1]}`);
  const ok = await crypto.subtle.verify(
    "HMAC",
    await hmacKey(sessionSecret(env)),
    fromB64Url(parts[2]),
    data
  );
  if (!ok) return null;
  try {
    const payload = JSON.parse(new TextDecoder().decode(fromB64Url(parts[1])));
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

// ---------- session helpers ----------

export const COOKIE_NAME = SESSION_COOKIE;
export const SESSION_MAX_AGE = SESSION_TTL;

export function sessionCookie(token) {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_TTL}`;
}

export function clearSessionCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`;
}

export async function currentUser(context) {
  const { request, env } = context;
  const cookieHeader = request.headers.get("Cookie") || "";
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`));
  if (!match) return null;
  const payload = await verifySession(decodeURIComponent(match[1]), env);
  if (!payload) return null;
  const row = await env.DB.prepare("SELECT id, username, role, created_at FROM users WHERE id = ?")
    .bind(payload.uid)
    .first();
  return row || null;
}

export async function requireUser(context) {
  const user = await currentUser(context);
  return user;
}

export async function requireAdmin(context) {
  const user = await currentUser(context);
  if (!user || user.role !== "admin") return null;
  return user;
}
