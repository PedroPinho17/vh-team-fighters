/**
 * Local media proxy (development only).
 *
 * Local Garage serves public files by virtual host (`<bucket>.web.garage.localhost:3902`).
 * Browsers resolve `*.localhost` by themselves, but Node (the Next image optimizer) asks
 * the operating system, which usually cannot. In development, media URLs on that host are
 * served from `/media/<key>` on the site itself; the route handler forwards the request to
 * Garage at 127.0.0.1 with the bucket's Host header. Production never uses this path.
 */

export const MEDIA_PROXY_PREFIX = "/media";

export const DEFAULT_MEDIA_BASE = "http://vh-media.web.garage.localhost:3902";

const LOCAL_GARAGE_WEB_SUFFIX = ".web.garage.localhost";

/** Each path segment of a media key: letters, digits, `_`, `-` and `.`, never `.` or `..`. */
const SAFE_SEGMENT = /^[\w.-]{1,200}$/;

export function mediaPublicBase(): string {
  return (process.env.NEXT_PUBLIC_S3_PUBLIC_URL ?? DEFAULT_MEDIA_BASE).replace(/\/$/, "");
}

/** True for the local Garage web endpoint: `http://<bucket>.web.garage.localhost[:port]`. */
export function isLocalGarageWebUrl(url: URL): boolean {
  return (
    url.protocol === "http:" &&
    url.hostname.endsWith(LOCAL_GARAGE_WEB_SUFFIX) &&
    url.hostname.length > LOCAL_GARAGE_WEB_SUFFIX.length
  );
}

/** Configured media origin when it is local Garage and this is not a production build. */
function localGarageBase(): URL | null {
  if (process.env.NODE_ENV === "production") return null;
  try {
    const base = new URL(mediaPublicBase());
    return isLocalGarageWebUrl(base) ? base : null;
  } catch {
    return null;
  }
}

export function isDevMediaProxyEnabled(): boolean {
  return localGarageBase() !== null;
}

/**
 * Same-site `/media/...` path for an absolute URL on the configured local Garage host
 * (also old rows that stored the full URL). Any other URL is returned unchanged.
 */
export function toDevMediaUrl(url: string): string {
  const base = localGarageBase();
  if (!base) return url;
  let candidate: URL;
  try {
    candidate = new URL(url);
  } catch {
    return url;
  }
  if (candidate.origin !== base.origin) return url;
  const path = candidate.pathname === "/" ? "" : candidate.pathname;
  if (!path) return url;
  return `${MEDIA_PROXY_PREFIX}${path}${candidate.search}`;
}

export function isDevMediaPath(url: string): boolean {
  return url.startsWith(`${MEDIA_PROXY_PREFIX}/`) && isDevMediaProxyEnabled();
}

export type MediaUpstream = {
  /** Always 127.0.0.1: the Garage web port is published there by docker-compose. */
  hostname: string;
  port: number;
  /** Host header Garage uses to pick the bucket. */
  hostHeader: string;
  path: string;
};

/** Where `/media/<segments>` is fetched from, or null when the proxy is off or the key is unsafe. */
export function mediaUpstream(segments: readonly string[]): MediaUpstream | null {
  const base = localGarageBase();
  if (!base) return null;
  if (segments.length === 0) return null;
  for (const segment of segments) {
    if (!SAFE_SEGMENT.test(segment) || segment === "." || segment === "..") return null;
  }
  return {
    hostname: "127.0.0.1",
    port: base.port ? Number(base.port) : 80,
    hostHeader: base.hostname,
    path: `/${segments.map(encodeURIComponent).join("/")}`,
  };
}
