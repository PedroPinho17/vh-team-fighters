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

/**
 * Language for a first visit, from the browser's Accept-Language: the supported language with the
 * highest q-value (primary subtag only, so en-GB, pt-BR and es-MX count as en, pt and es); ties
 * keep the header order. Unsupported, malformed or missing headers fall back to Portuguese.
 */
export function detectLocaleFromAcceptLanguage(header: string | null | undefined): PublicLocale {
  let best: { locale: PublicLocale; q: number } | null = null;
  for (const part of (header ?? "").split(",")) {
    const [range, ...params] = part.trim().split(";");
    const primary = (range ?? "").trim().toLowerCase().split("-")[0] ?? "";
    if (!isPublicLocale(primary)) continue;
    let q = 1;
    for (const param of params) {
      const [key, value] = param.trim().split("=");
      if (key?.trim().toLowerCase() !== "q") continue;
      q = Number(value);
      if (!Number.isFinite(q)) q = 0;
    }
    if (q <= 0 || q > 1) continue;
    if (!best || q > best.q) best = { locale: primary, q };
  }
  return best?.locale ?? "pt";
}

/** Search engines and link previews: they always get the default (Portuguese) page. */
const CRAWLER_USER_AGENT =
  /bot\b|crawler|spider|crawling|slurp|googlebot|bingbot|duckduckbot|baiduspider|yandex|facebookexternalhit|facebot|ia_archiver|applebot|linkedinbot|twitterbot|whatsapp|telegrambot|slackbot|discordbot|embedly|pinterest|semrush|ahrefs|mj12bot|petalbot|bytespider|gptbot|lighthouse|chrome-lighthouse|pagespeed/i;

export function isCrawlerUserAgent(userAgent: string | null | undefined): boolean {
  return CRAWLER_USER_AGENT.test(userAgent ?? "");
}

export function readLocaleFromCookieHeader(header: string | null | undefined): PublicLocale {
  const match = /(?:^|; )vh_locale=([^;]*)/.exec(header ?? "");
  return parseLocale(match?.[1]);
}

/** Cookie written by the language switcher. SameSite=Lax, one year, site-wide. */
export function localeCookieValue(locale: PublicLocale): string {
  return `${LOCALE_COOKIE}=${locale}; Path=/; Max-Age=${LOCALE_MAX_AGE}; SameSite=Lax`;
}

/** BCP 47 tags for dates / `<html lang>` — same map as `@vh/shared` FORMAT_BCP47. */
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

/** BCP 47 tag for `<html lang>` and hreflang. */
export const HTML_LANG: Record<PublicLocale, string> = DATE_LOCALE;

export const OG_LOCALE: Record<PublicLocale, string> = {
  pt: "pt_PT",
  en: "en_GB",
  es: "es_ES",
  fr: "fr_FR",
};

/** `?lang=xx` on any public URL selects the language (shareable links, hreflang targets). */
export const LANG_QUERY = "lang";

/** Request header the middleware sets with the pathname, for the root layout. */
export const PATHNAME_HEADER = "x-vh-pathname";

export function isPublicLocale(value: string | null | undefined): value is PublicLocale {
  return (PUBLIC_LOCALES as readonly string[]).includes(value ?? "");
}

/** The back office is Portuguese only, whatever the visitor's public language. */
export function isAdminPath(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

/** Cookie header with vh_locale replaced (or added), other cookies untouched. */
export function withLocaleCookie(header: string | null | undefined, locale: PublicLocale): string {
  const others = (header ?? "")
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part && !part.startsWith(`${LOCALE_COOKIE}=`));
  return [...others, `${LOCALE_COOKIE}=${locale}`].join("; ");
}

export function localizedPath(pathname: string, locale: PublicLocale): string {
  return `${pathname}?${LANG_QUERY}=${locale}`;
}

/**
 * hreflang alternates for a public page. Every language lives on the same path,
 * selected by `?lang=`; the bare path is the default (Portuguese unless the
 * visitor already chose a language).
 */
export function languageAlternates(pathname: string, locale: PublicLocale) {
  const languages: Record<string, string> = {};
  for (const code of PUBLIC_LOCALES) languages[HTML_LANG[code]] = localizedPath(pathname, code);
  languages["x-default"] = pathname;
  return {
    canonical: locale === "pt" ? pathname : localizedPath(pathname, locale),
    languages,
  };
}
