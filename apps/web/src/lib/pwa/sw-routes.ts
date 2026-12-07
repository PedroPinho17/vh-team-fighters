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

/** Paths that must never be served from cache (admin, API, auth). */
export function isSensitivePath(pathname: string): boolean {
  if (pathname === "/api" || pathname.startsWith("/api/")) return true;
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return true;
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

export function isSameOriginImageOrFont(pathname: string): boolean {
  if (pathname.startsWith("/icons/")) return true;
  return /\.(?:png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf)$/i.test(pathname);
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
  if (isNextStaticAsset(pathname)) return "cache-first";
  if (isSameOriginImageOrFont(pathname)) return "stale-while-revalidate";
  return "bypass";
}
