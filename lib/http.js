// Shared HTTP helpers (Workers + local dev server dono me chalta hai)

export function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });
}

export async function readJson(request) {
  try {
    const data = await request.json();
    if (!data || typeof data !== "object" || Array.isArray(data)) return null;
    return data;
  } catch {
    return null;
  }
}

export function getCookie(request, name) {
  const header = request.headers.get("Cookie") || "";
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

export function buildCookie(name, value, { maxAge = 0, expires = null } = {}) {
  const bits = [`${name}=${encodeURIComponent(value)}`, "Path=/", "HttpOnly", "SameSite=Strict"];
  if (maxAge) bits.push(`Max-Age=${maxAge}`);
  if (expires) bits.push(`Expires=${expires}`);
  return bits.join("; ");
}

export function clientIp(request) {
  return (
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ||
    "local"
  );
}

export function clean(value, max = 200) {
  return String(value ?? "").trim().slice(0, max);
}

export function isEmail(value) {
  return /^[^\s@]{1,64}@[^\s@]{1,120}\.[^\s@]{2,}$/.test(value);
}
