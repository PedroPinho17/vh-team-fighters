/**
 * Locale-aware formatting for the site and backoffice.
 * Time zone is always Europe/Lisbon; currency is always EUR.
 * Display locale follows the active app language (pt/en/es/fr → BCP 47).
 */

export const FORMAT_TIME_ZONE = "Europe/Lisbon";
export const FORMAT_CURRENCY = "EUR";
/** Default / admin / CSV / email fallback. */
export const FORMAT_LOCALE = "pt-PT";

export const APP_LANGS = ["pt", "en", "es", "fr"] as const;
export type AppLang = (typeof APP_LANGS)[number];

/** App language code → BCP 47 tag (same map as web DATE_LOCALE / HTML_LANG). */
export const FORMAT_BCP47: Record<AppLang, string> = {
  pt: "pt-PT",
  en: "en-GB",
  es: "es-ES",
  fr: "fr-FR",
};

export type FormatLocaleOptions = {
  /** BCP 47 tag; default `pt-PT`. Prefer `getFormat(lang)` over passing this. */
  locale?: string;
  /** IANA time zone; default `Europe/Lisbon`. */
  timeZone?: string;
};

/** Resolve pt|en|es|fr (or a known BCP 47 tag) to an app language; unknown → pt. */
export function resolveAppLang(lang?: string | null): AppLang {
  if (lang == null || lang === "") return "pt";
  const raw = lang.trim().toLowerCase();
  if ((APP_LANGS as readonly string[]).includes(raw)) return raw as AppLang;
  for (const code of APP_LANGS) {
    if (FORMAT_BCP47[code].toLowerCase() === raw) return code;
  }
  // "en-us" / "pt-br" style → primary subtag when it matches an app lang.
  const primary = raw.split(/[-_]/)[0];
  if ((APP_LANGS as readonly string[]).includes(primary)) return primary as AppLang;
  return "pt";
}

function opts(options?: FormatLocaleOptions) {
  return {
    locale: options?.locale ?? FORMAT_LOCALE,
    timeZone: options?.timeZone ?? FORMAT_TIME_ZONE,
  };
}

/** Coerce ISO date / Date / epoch ms into a Date; invalid → null. */
export function toValidDate(input: Date | string | number | null | undefined): Date | null {
  if (input == null || input === "") return null;
  if (input instanceof Date) return Number.isNaN(input.getTime()) ? null : input;
  if (typeof input === "number") {
    const d = new Date(input);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  // Plain calendar day (billing / API) → noon UTC so Lisbon stays on that civil day.
  if (/^\d{4}-\d{2}-\d{2}$/.test(input)) {
    const d = new Date(`${input}T12:00:00.000Z`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(input);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Replace Intl grouping / currency NBSPs with a plain space for stable UI/email copy. */
function normalizeIntlSpaces(value: string): string {
  return value.replace(/[\u00a0\u202f]/g, " ");
}

/** `09/12/2026` (order follows the BCP 47 locale; pt/en-GB/es/fr are day/month/year). */
export function formatDate(
  input: Date | string | number | null | undefined,
  options?: FormatLocaleOptions,
): string {
  const d = toValidDate(input);
  if (!d) return "—";
  const { locale, timeZone } = opts(options);
  return new Intl.DateTimeFormat(locale, {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

/** `09/12/2026, 19:00` (24h, Lisbon). */
export function formatDateTime(
  input: Date | string | number | null | undefined,
  options?: FormatLocaleOptions,
): string {
  const d = toValidDate(input);
  if (!d) return "—";
  const { locale, timeZone } = opts(options);
  return new Intl.DateTimeFormat(locale, {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

/** `19:00` (24h, Lisbon). */
export function formatTime(
  input: Date | string | number | null | undefined,
  options?: FormatLocaleOptions,
): string {
  const d = toValidDate(input);
  if (!d) return "—";
  const { locale, timeZone } = opts(options);
  return new Intl.DateTimeFormat(locale, {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

/** Long month + year, e.g. `dezembro de 2026` / `December 2026`. */
export function formatMonth(
  input: Date | string | number | null | undefined,
  options?: FormatLocaleOptions,
): string {
  const d = toValidDate(input);
  if (!d) return "—";
  const { locale, timeZone } = opts(options);
  return new Intl.DateTimeFormat(locale, {
    timeZone,
    month: "long",
    year: "numeric",
  }).format(d);
}

/** Weekday name. */
export function formatWeekday(
  input: Date | string | number | null | undefined,
  options?: FormatLocaleOptions & { style?: "long" | "short" | "narrow" },
): string {
  const d = toValidDate(input);
  if (!d) return "—";
  const { locale, timeZone } = opts(options);
  return new Intl.DateTimeFormat(locale, {
    timeZone,
    weekday: options?.style ?? "long",
  }).format(d);
}

/** Integer cents → EUR string in the given locale. */
export function formatCurrency(cents: number, options?: FormatLocaleOptions): string {
  const { locale } = opts(options);
  const euros = cents / 100;
  return normalizeIntlSpaces(
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency: FORMAT_CURRENCY,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(euros),
  );
}

/** General number. */
export function formatNumber(
  value: number,
  options?: FormatLocaleOptions & { maximumFractionDigits?: number; minimumFractionDigits?: number },
): string {
  const { locale } = opts(options);
  return normalizeIntlSpaces(
    new Intl.NumberFormat(locale, {
      maximumFractionDigits: options?.maximumFractionDigits ?? 1,
      minimumFractionDigits: options?.minimumFractionDigits,
    }).format(value),
  );
}

/**
 * Ratio or already-scaled percent: `0.155` → locale percent string;
 * `15.5` with `{ alreadyPercent: true }` → same.
 */
export function formatPercent(
  value: number,
  options?: FormatLocaleOptions & { alreadyPercent?: boolean; maximumFractionDigits?: number },
): string {
  const { locale } = opts(options);
  const ratio = options?.alreadyPercent ? value / 100 : value;
  return normalizeIntlSpaces(
    new Intl.NumberFormat(locale, {
      style: "percent",
      maximumFractionDigits: options?.maximumFractionDigits ?? 1,
    }).format(ratio),
  );
}

const RELATIVE_DIVISIONS: Array<{ amount: number; unit: Intl.RelativeTimeFormatUnit }> = [
  { amount: 60, unit: "second" },
  { amount: 60, unit: "minute" },
  { amount: 24, unit: "hour" },
  { amount: 7, unit: "day" },
  { amount: 4.34524, unit: "week" },
  { amount: 12, unit: "month" },
  { amount: Number.POSITIVE_INFINITY, unit: "year" },
];

/** Relative time vs `now` (default: current instant). */
export function formatRelativeTime(
  input: Date | string | number | null | undefined,
  now: Date | string | number = new Date(),
  options?: FormatLocaleOptions,
): string {
  const target = toValidDate(input);
  const base = toValidDate(now);
  if (!target || !base) return "—";
  const { locale } = opts(options);
  let duration = (target.getTime() - base.getTime()) / 1000;
  for (const division of RELATIVE_DIVISIONS) {
    if (Math.abs(duration) < division.amount) {
      return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(
        Math.round(duration),
        division.unit,
      );
    }
    duration /= division.amount;
  }
  return "—";
}

/**
 * Cents → form input string with the locale decimal separator, no grouping
 * (`35,00` pt / `35.00` en-GB). Pair with `parseEurosToCents` (accepts `,` and `.`).
 */
export function formatCentsInput(cents: number, options?: FormatLocaleOptions): string {
  const { locale } = opts(options);
  return normalizeIntlSpaces(
    new Intl.NumberFormat(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
      useGrouping: false,
    }).format(cents / 100),
  );
}

/**
 * Calendar parts for `now` in a given time zone (default Lisbon).
 * Useful for billing periods and DST-safe «today».
 */
export function zonedDateParts(
  now: Date = new Date(),
  options?: FormatLocaleOptions,
): { year: number; month: number; day: number; hour: number; minute: number; ymd: string; yearMonth: string } {
  const { timeZone } = opts(options);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "0";
  const year = Number(get("year"));
  const month = Number(get("month"));
  const day = Number(get("day"));
  let hour = Number(get("hour"));
  // Some engines emit "24" for midnight.
  if (hour === 24) hour = 0;
  const minute = Number(get("minute"));
  const ymd = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return { year, month, day, hour, minute, ymd, yearMonth: ymd.slice(0, 7) };
}

/** Conjunction list («Boxe, Kickboxing e Muay Thai») via Intl.ListFormat. */
export function formatList(
  items: readonly string[],
  options?: FormatLocaleOptions & { style?: "long" | "short" | "narrow"; type?: "conjunction" | "disjunction" | "unit" },
): string {
  const cleaned = items.map((s) => s.trim()).filter(Boolean);
  if (!cleaned.length) return "";
  if (cleaned.length === 1) return cleaned[0];
  const { locale } = opts(options);
  try {
    return new Intl.ListFormat(locale, {
      style: options?.style ?? "long",
      type: options?.type ?? "conjunction",
    }).format(cleaned);
  } catch {
    return cleaned.join(", ");
  }
}

export type Formatters = {
  lang: AppLang;
  locale: string;
  timeZone: typeof FORMAT_TIME_ZONE;
  formatDate: (input: Date | string | number | null | undefined) => string;
  formatDateTime: (input: Date | string | number | null | undefined) => string;
  formatTime: (input: Date | string | number | null | undefined) => string;
  formatMonth: (input: Date | string | number | null | undefined) => string;
  formatWeekday: (
    input: Date | string | number | null | undefined,
    style?: "long" | "short" | "narrow",
  ) => string;
  formatCurrency: (cents: number) => string;
  formatNumber: (
    value: number,
    options?: { maximumFractionDigits?: number; minimumFractionDigits?: number },
  ) => string;
  formatPercent: (
    value: number,
    options?: { alreadyPercent?: boolean; maximumFractionDigits?: number },
  ) => string;
  formatRelativeTime: (
    input: Date | string | number | null | undefined,
    now?: Date | string | number,
  ) => string;
  formatCentsInput: (cents: number) => string;
  formatList: (items: readonly string[]) => string;
};

/**
 * Bound formatters for an app language (`pt`/`en`/`es`/`fr`) or BCP 47 tag.
 * Unknown languages fall back to Portuguese (`pt-PT`). Time zone stays Lisbon; currency EUR.
 */
export function getFormat(lang?: string | null): Formatters {
  const appLang = resolveAppLang(lang);
  const locale = FORMAT_BCP47[appLang];
  const base: FormatLocaleOptions = { locale, timeZone: FORMAT_TIME_ZONE };
  return {
    lang: appLang,
    locale,
    timeZone: FORMAT_TIME_ZONE,
    formatDate: (input) => formatDate(input, base),
    formatDateTime: (input) => formatDateTime(input, base),
    formatTime: (input) => formatTime(input, base),
    formatMonth: (input) => formatMonth(input, base),
    formatWeekday: (input, style) => formatWeekday(input, { ...base, style }),
    formatCurrency: (cents) => formatCurrency(cents, base),
    formatNumber: (value, options) => formatNumber(value, { ...base, ...options }),
    formatPercent: (value, options) => formatPercent(value, { ...base, ...options }),
    formatRelativeTime: (input, now) => formatRelativeTime(input, now ?? new Date(), base),
    formatCentsInput: (cents) => formatCentsInput(cents, base),
    formatList: (items) => formatList(items, base),
  };
}
