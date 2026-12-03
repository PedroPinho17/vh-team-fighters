const BASE = "http://admin.invalid";

/**
 * Return `raw` only if it is a same-origin path inside /admin (never the login page,
 * never `//host`, backslashes or absolute URLs). Anything else → null.
 */
export function safeAdminNext(raw: string | null | undefined): string | null {
  if (!raw || !raw.startsWith("/admin") || raw.startsWith("//") || raw.includes("\\")) {
    return null;
  }
  let url: URL;
  try {
    url = new URL(raw, BASE);
  } catch {
    return null;
  }
  if (url.origin !== BASE) return null;
  const { pathname } = url;
  if (pathname !== "/admin" && !pathname.startsWith("/admin/")) return null; // e.g. /administrator
  if (pathname === "/admin/login" || pathname.startsWith("/admin/login/")) return null;
  return pathname + url.search;
}
