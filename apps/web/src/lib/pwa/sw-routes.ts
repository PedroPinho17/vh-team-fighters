/**
 * Pure classification of requests for the service worker.
 * Keep behaviour in sync with public/sw.js (tested together in pwa.spec.ts).
 */

export type SwStrategy =
  | "bypass"
  | "network-only-nav"
  | "network-first-nav"
  | "cache-first"
  | "stale-while-revalidate";

/**
 * Paths that must never be served from cache: admin, API (auth included), auth pages and
 * /media (athlete photos and other uploads). RGPD: no personal data in the SW caches.
 */
export function isSensitivePath(pathname: string): boolean {
  if (pathname === "/api" || pathname.startsWith("/api/")) return true;
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return true;
  if (pathname === "/media" || pathname.startsWith("/media/")) return true;
  // Reserved public auth URLs (not used today; keep network-only if added later).
  const authExact = new Set([
    "/entrar",
    "/registo",
    "/registar",
    "/login",
    "/forgot-password",
    "/reset-password",
    "/change-password",
  ]);
  if (authExact.has(pathname)) return true;
  if (
    pathname.startsWith("/entrar/") ||
    pathname.startsWith("/registo/") ||
    pathname.startsWith("/registar/")
  ) {
    return true;
  }
  return false;
}

export function isNextStaticAsset(pathname: string): boolean {
  return pathname.startsWith("/_next/static/");
}

/** App icons and fonts never change under the same URL: cache-first. */
export function isIconOrFont(pathname: string): boolean {
  if (pathname.startsWith("/icons/")) return true;
  return /\.(?:woff2?|ttf|otf)$/i.test(pathname);
}

/** Other same-origin images of the public site: stale-while-revalidate. */
export function isSameOriginImage(pathname: string): boolean {
  return /\.(?:png|jpe?g|gif|webp|avif|svg|ico)$/i.test(pathname);
}

export function classifySwRequest(input: {
  method: string;
  url: string;
  origin: string;
  mode?: string;
}): SwStrategy {
  const method = input.method.toUpperCase();
  if (method !== "GET" && method !== "HEAD") return "bypass";

  let parsed: URL;
  try {
    parsed = new URL(input.url);
  } catch {
    return "bypass";
  }
  if (parsed.origin !== input.origin) return "bypass";

  const pathname = parsed.pathname;
  const isNavigate = input.mode === "navigate";

  if (isSensitivePath(pathname)) {
    return isNavigate ? "network-only-nav" : "bypass";
  }

  if (isNavigate) return "network-first-nav";
  if (isNextStaticAsset(pathname) || isIconOrFont(pathname)) return "cache-first";
  if (isSameOriginImage(pathname)) return "stale-while-revalidate";
  return "bypass";
}
