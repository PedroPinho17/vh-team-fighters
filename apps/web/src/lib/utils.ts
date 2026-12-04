import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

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

export function mediaUrl(key?: string | null, version?: string | number | Date | null) {
  if (!key) return null;
  let url = key;
  if (!key.startsWith("http")) {
    const base =
      process.env.NEXT_PUBLIC_S3_PUBLIC_URL ??
      "http://vh-media.web.garage.localhost:3902";
    // R2 public / Garage website: só a key. Path-style legado: NEXT_PUBLIC_S3_INCLUDE_BUCKET=true
    if (process.env.NEXT_PUBLIC_S3_INCLUDE_BUCKET === "true") {
      const bucket = process.env.NEXT_PUBLIC_S3_BUCKET ?? "vh-media";
      url = `${base.replace(/\/$/, "")}/${bucket}/${key}`;
    } else {
      url = `${base.replace(/\/$/, "")}/${key}`;
    }
  }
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
