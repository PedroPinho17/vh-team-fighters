/** Defaults match the previous hardcodes so the public site looks unchanged until edited. */
export const SITE_LIMIT_DEFAULTS = {
  associationBarDaysBefore: 7,
  scheduleNoticeDaysAhead: 14,
  homeNewsCount: 3,
  homeEventsCount: 3,
  homeFeaturedMax: 3,
  footerSponsorsMax: 8,
} as const;

export type SiteLimitKey = keyof typeof SITE_LIMIT_DEFAULTS;

/** Clamp a stored integer to the allowed range, or return the default. */
export function resolveSiteLimit(
  key: SiteLimitKey,
  raw: number | null | undefined,
): number {
  const fallback = SITE_LIMIT_DEFAULTS[key];
  if (raw == null || !Number.isFinite(raw)) return fallback;
  const n = Math.trunc(raw);
  switch (key) {
    case "associationBarDaysBefore":
      return n < 0 || n > 60 ? fallback : n;
    case "scheduleNoticeDaysAhead":
      return n < 1 || n > 60 ? fallback : n;
    case "homeNewsCount":
    case "homeEventsCount":
    case "homeFeaturedMax":
      return n < 1 || n > 12 ? fallback : n;
    case "footerSponsorsMax":
      return n < 0 || n > 24 ? fallback : n;
    default:
      return fallback;
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** First usable email in order: setting → env → club contact. */
export function resolveEnrollmentNotifyEmail(opts: {
  setting?: string | null;
  env?: string | null;
  contactEmail?: string | null;
}): string | null {
  for (const value of [opts.setting, opts.env, opts.contactEmail]) {
    const trimmed = typeof value === "string" ? value.trim() : "";
    if (trimmed && EMAIL_RE.test(trimmed)) return trimmed;
  }
  return null;
}

/** Domain only (no local-part) for safe log messages. */
export function emailDomainForLog(email: string): string {
  const at = email.lastIndexOf("@");
  return at >= 0 ? email.slice(at + 1) : "?";
}

/** Current PWA short_name, kept when the backoffice field is empty. */
export const APP_SHORT_NAME_FALLBACK = "VHTF";

/** PWA short_name: trimmed setting (max 12) → "VHTF" (the value used before this setting). */
export function resolveAppShortName(appShortName: string | null | undefined): string {
  const fromSetting = appShortName?.trim();
  return fromSetting ? fromSetting.slice(0, 12) : APP_SHORT_NAME_FALLBACK;
}
