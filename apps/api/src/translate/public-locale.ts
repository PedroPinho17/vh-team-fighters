export const PUBLIC_LOCALES = ["pt", "en", "es", "fr"] as const;
export type PublicLocale = (typeof PUBLIC_LOCALES)[number];

/** DeepL target codes. Portuguese is the source and never calls the API. */
export const DEEPL_TARGET: Record<Exclude<PublicLocale, "pt">, "en-GB" | "es" | "fr"> = {
  en: "en-GB",
  es: "es",
  fr: "fr",
};

/** Invalid or missing values fall back to Portuguese. */
export function parsePublicLocale(raw: unknown): PublicLocale {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const text = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (text === "en" || text === "es" || text === "fr" || text === "pt") return text;
  return "pt";
}

export function normalizeSource(text: string): string {
  return text.normalize("NFC").trim();
}
