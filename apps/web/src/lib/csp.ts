/**
 * Nonce-based Content Security Policy for HTML pages (set per request in middleware.ts).
 * No "@/" imports: the middleware and next.config both load it.
 *
 * Shipped as Content-Security-Policy-Report-Only unless CSP_ENFORCE=true. The small static
 * policy in security-headers.ts (frame-ancestors, frame-src, object-src, base-uri) stays
 * enforced on every response either way.
 */

export const CSP_NONCE_HEADER = "x-nonce";
export const CSP_REPORT_PATH = "/csp-report";
export const OSM_TILE_ORIGIN = "https://tile.openstreetmap.org";
export const GOOGLE_MAPS_FRAME_ORIGIN = "https://www.google.com";

/** Local object storage (Garage) used outside production (S3_ENDPOINT may say localhost). */
const DEV_MEDIA_ORIGINS = [
  "http://127.0.0.1:3900",
  "http://127.0.0.1:3902",
  "http://localhost:3900",
  "http://localhost:3902",
  "http://vh-media.web.garage.localhost:3902",
];

export type CspEnv = {
  NODE_ENV?: string;
  CSP_ENFORCE?: string;
  /** Extra img-src / connect-src origins, comma or space separated. */
  CSP_IMG_SRC?: string;
  CSP_CONNECT_SRC?: string;
  /** Where public media is read from (<img>, <video>). */
  NEXT_PUBLIC_S3_PUBLIC_URL?: string;
  S3_PUBLIC_URL?: string;
  /** Host of the presigned upload URLs the browser PUTs to (same value as the API's). */
  S3_ENDPOINT?: string;
  NEXT_PUBLIC_SENTRY_DSN?: string;
};

/** `https://host[:port]` of a URL, or null when it is not an http(s) URL. */
export function originOf(raw: string | undefined | null): string | null {
  if (!raw?.trim()) return null;
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

function originList(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(/[\s,]+/)
    .map((part) => originOf(part))
    .filter((o): o is string => Boolean(o));
}

function unique(values: Array<string | null | undefined>): string[] {
  return [...new Set(values.filter((v): v is string => Boolean(v)))];
}

export function cspEnforced(env: CspEnv): boolean {
  return env.CSP_ENFORCE?.trim().toLowerCase() === "true";
}

export function cspHeaderName(env: CspEnv): "Content-Security-Policy" | "Content-Security-Policy-Report-Only" {
  return cspEnforced(env) ? "Content-Security-Policy" : "Content-Security-Policy-Report-Only";
}

/** Origins the pages really use, from the environment. */
export function cspOrigins(env: CspEnv): { img: string[]; connect: string[]; media: string[] } {
  const isDev = env.NODE_ENV !== "production";
  const publicMedia = unique([originOf(env.NEXT_PUBLIC_S3_PUBLIC_URL), originOf(env.S3_PUBLIC_URL)]);
  const dev = isDev ? DEV_MEDIA_ORIGINS : [];
  return {
    img: unique([...publicMedia, OSM_TILE_ORIGIN, ...dev, ...originList(env.CSP_IMG_SRC)]),
    media: unique([...publicMedia, ...dev]),
    connect: unique([
      originOf(env.S3_ENDPOINT),
      ...publicMedia,
      originOf(env.NEXT_PUBLIC_SENTRY_DSN),
      ...dev,
      ...originList(env.CSP_CONNECT_SRC),
    ]),
  };
}

/** Fresh base64 nonce (128 bits) for one response. */
export function createNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

export function buildContentSecurityPolicy(nonce: string, env: CspEnv): string {
  const isDev = env.NODE_ENV !== "production";
  const origins = cspOrigins(env);
  const directives: Array<[string, string[]]> = [
    ["default-src", ["'self'"]],
    // 'strict-dynamic': scripts loaded by a nonced script are trusted; hosts are ignored.
    // Dev only: React Refresh needs eval.
    ["script-src", ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", ...(isDev ? ["'unsafe-eval'"] : [])]],
    // React style={{…}} attributes, Leaflet and SweetAlert2 set inline styles: no nonce for those.
    ["style-src", ["'self'", "'unsafe-inline'"]],
    ["img-src", ["'self'", "data:", "blob:", ...origins.img]],
    ["font-src", ["'self'", "data:"]],
    ["media-src", ["'self'", "blob:", ...origins.media]],
    // Dev: webpack HMR over WebSocket.
    ["connect-src", ["'self'", ...origins.connect, ...(isDev ? ["ws:"] : [])]],
    ["frame-src", [GOOGLE_MAPS_FRAME_ORIGIN]],
    ["worker-src", ["'self'", "blob:"]],
    ["manifest-src", ["'self'"]],
    ["form-action", ["'self'"]],
    ["frame-ancestors", ["'none'"]],
    ["object-src", ["'none'"]],
    ["base-uri", ["'self'"]],
    ["report-uri", [CSP_REPORT_PATH]],
  ];
  return directives.map(([name, values]) => `${name} ${values.join(" ")}`).join("; ");
}
