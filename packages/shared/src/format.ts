/**
 * Locale formatting for the site and backoffice.
 * Defaults: BCP 47 `pt-PT`, calendar/clock in `Europe/Lisbon`.
 */

export const FORMAT_LOCALE = "pt-PT";
export const FORMAT_TIME_ZONE = "Europe/Lisbon";

export type FormatLocaleOptions = {
  /** BCP 47 tag; default `pt-PT`. */
  locale?: string;
  /** IANA time zone; default `Europe/Lisbon`. */
  timeZone?: string;
};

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

/** `09/12/2026` */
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

/** `09/12/2026, 19:00` */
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

/** `19:00` (24h) */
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

/** `dezembro de 2026` */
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

/** Weekday name, e.g. `segunda-feira`. */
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

/** Replace Intl grouping / currency NBSPs with a plain space for stable UI/email copy. */
function normalizeIntlSpaces(value: string): string {
  return value.replace(/[\u00a0\u202f]/g, " ");
}

/** Integer cents → `35,00 €`. */
export function formatCurrency(cents: number, options?: FormatLocaleOptions): string {
  const { locale } = opts(options);
  const euros = cents / 100;
  return normalizeIntlSpaces(
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency: "EUR",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(euros),
  );
}

/** General number, e.g. `1 234,5`. */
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
 * Ratio or already-scaled percent: `0.155` → `15,5 %`, `15.5` with `{ alreadyPercent: true }` → `15,5 %`.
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

/** `há 2 dias` / `daqui a 3 horas` relative to `now` (default: current instant). */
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
