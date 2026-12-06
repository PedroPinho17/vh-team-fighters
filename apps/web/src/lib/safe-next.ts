const BASE = "http://admin.invalid";
const CONTROL = /[\u0000-\u001F\u007F]/;

/**
 * Return `raw` only if it is a same-origin path inside /admin (never the login page,
 * never `//host`, backslashes, schemes or encoded/control-character tricks). Anything else → null.
 */
export function safeAdminNext(raw: string | null | undefined): string | null {
  if (typeof raw !== "string" || !raw) return null;
  if (CONTROL.test(raw) || raw.includes("\\") || /%5c/i.test(raw) || /%0[0-9a-f]/i.test(raw)) {
    return null;
  }
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return null;
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }
  if (
    CONTROL.test(decoded) ||
    decoded.includes("\\") ||
    decoded.startsWith("//") ||
    !decoded.startsWith("/")
  ) {
    return null;
  }
  let url: URL;
  try {
    url = new URL(raw, BASE);
  } catch {
    return null;
  }
  if (url.origin !== BASE || url.username || url.password) return null;
  const { pathname } = url;
  if (pathname !== "/admin" && !pathname.startsWith("/admin/")) return null; // e.g. /administrator
  if (pathname === "/admin/login" || pathname.startsWith("/admin/login/")) return null;
  const out = pathname + url.search;
  if (CONTROL.test(out) || out.includes("\\") || out.includes("//")) return null;
  return out;
}
