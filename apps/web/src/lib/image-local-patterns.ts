/**
 * Local image sources that next/image may load (wired in next.config.ts → images.localPatterns).
 * No "@/" imports here: next.config.ts loads this file directly.
 *
 * Media URLs carry `?v=<timestamp>` so a replaced photo is not served from cache. Next.js 16
 * rejects local images with a query string unless a pattern allows it, so only the two media
 * paths accept one; every other local image (files in public/, static imports) must have none.
 */
import { MEDIA_PROXY_PREFIX } from "./media-dev-proxy";

/** Private media read through the API (athlete photos, coach CVs); re-exported by utils.ts. */
export const PRIVATE_MEDIA_PATH = "/api/admin/media/private";

export type LocalImagePattern = { pathname: string; search?: string };

export const IMAGE_LOCAL_PATTERNS: LocalImagePattern[] = [
  // Development media proxy (local Garage); any `?v=` value.
  { pathname: `${MEDIA_PROXY_PREFIX}/**` },
  // Private media through the API; any `?v=` value.
  { pathname: `${PRIVATE_MEDIA_PATH}/**` },
  // Everything else local, without a query string.
  { pathname: "/**", search: "" },
];
