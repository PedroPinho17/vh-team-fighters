export const PUBLIC_LOCALES = ["pt", "en", "es", "fr"] as const;
export type PublicLocale = (typeof PUBLIC_LOCALES)[number];

export const LOCALE_COOKIE = "vh_locale";
export const LOCALE_MAX_AGE = 60 * 60 * 24 * 365;

export function parseLocale(value: string | null | undefined): PublicLocale {
  let text = "";
  try {
    text = decodeURIComponent(value ?? "").trim().toLowerCase();
  } catch {
    return "pt";
  }
  if (text === "en" || text === "es" || text === "fr" || text === "pt") return text;
  return "pt";
}

export function readLocaleFromCookieHeader(header: string | null | undefined): PublicLocale {
  const match = /(?:^|; )vh_locale=([^;]*)/.exec(header ?? "");
  return parseLocale(match?.[1]);
}

/** Cookie written by the language switcher. SameSite=Lax, one year, site-wide. */
export function localeCookieValue(locale: PublicLocale): string {
  return `${LOCALE_COOKIE}=${locale}; Path=/; Max-Age=${LOCALE_MAX_AGE}; SameSite=Lax`;
}

export const DATE_LOCALE: Record<PublicLocale, string> = {
  pt: "pt-PT",
  en: "en-GB",
  es: "es-ES",
  fr: "fr-FR",
};

export function appendPublicLang(path: string, locale: PublicLocale): string {
  if (!path.startsWith("/api/public/") || /[?&]lang=/.test(path)) return path;
  return `${path}${path.includes("?") ? "&" : "?"}lang=${locale}`;
}
