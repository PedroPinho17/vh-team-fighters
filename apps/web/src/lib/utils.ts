import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { PRIVATE_MEDIA_PATH } from "./image-local-patterns";
import { isDevMediaPath, mediaPublicBase, toDevMediaUrl } from "./media-dev-proxy";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Epoch ms (or string/number) for `?v=` cache-busting on media URLs. */
export function mediaVersion(value?: string | number | Date | null): string | null {
  if (value == null || value === "") return null;
  if (value instanceof Date) {
    const t = value.getTime();
    return Number.isFinite(t) ? String(t) : null;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(Math.trunc(value)) : null;
  }
  const asDate = Date.parse(value);
  if (Number.isFinite(asDate)) return String(asDate);
  // Already a compact token (e.g. a unix timestamp string); anything else is ignored.
  return /^[\w.-]{1,64}$/.test(value) ? value : null;
}

/**
 * True when `url` is absolute and shares the origin of the configured media host
 * (NEXT_PUBLIC_S3_PUBLIC_URL or its local fallback), or is the local `/media/...` proxy
 * path used in development. Relative keys are not configured URLs.
 */
export function isConfiguredMediaUrl(url: string | null | undefined): boolean {
  if (url && isDevMediaPath(url)) return true;
  if (!url || !/^https?:\/\//i.test(url)) return false;
  try {
    const configured = new URL(mediaPublicBase());
    const candidate = new URL(url);
    return candidate.origin === configured.origin;
  } catch {
    return false;
  }
}

/**
 * Folders in the private bucket (athlete photos, coach CVs): never a public URL, read through
 * the API with the session cookie and a permission check.
 */
export const PRIVATE_MEDIA_FOLDERS = ["members", "cvs"] as const;
export { PRIVATE_MEDIA_PATH };

export function isPrivateMediaKey(key: string): boolean {
  const folder = key.split("/", 1)[0];
  return (PRIVATE_MEDIA_FOLDERS as readonly string[]).includes(folder) && /^[\w-]+\/[\w.-]+$/.test(key);
}

export function mediaUrl(key?: string | null, version?: string | number | Date | null) {
  if (!key) return null;
  if (isPrivateMediaKey(key)) {
    const bust = mediaVersion(version);
    return `${PRIVATE_MEDIA_PATH}/${key}${bust ? `?v=${encodeURIComponent(bust)}` : ""}`;
  }
  let url = key;
  if (!key.startsWith("http")) {
    const base = mediaPublicBase();
    // R2 public / Garage website: só a key. Path-style legado: NEXT_PUBLIC_S3_INCLUDE_BUCKET=true
    if (process.env.NEXT_PUBLIC_S3_INCLUDE_BUCKET === "true") {
      const bucket = process.env.NEXT_PUBLIC_S3_BUCKET ?? "vh-media";
      url = `${base}/${bucket}/${key}`;
    } else {
      url = `${base}/${key}`;
    }
  }
  // Development with local Garage: same-site path, so Node's image optimizer can fetch it.
  url = toDevMediaUrl(url);
  const bust = mediaVersion(version);
  if (!bust) return url;
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}v=${encodeURIComponent(bust)}`;
}

export const dayLabels: Record<string, string> = {
  MONDAY: "Segunda",
  TUESDAY: "Terça",
  WEDNESDAY: "Quarta",
  THURSDAY: "Quinta",
  FRIDAY: "Sexta",
  SATURDAY: "Sábado",
  SUNDAY: "Domingo",
};
