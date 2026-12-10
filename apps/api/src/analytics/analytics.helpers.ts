import { lisbonDate } from "../billing/billing.utils";

export type AnalyticsMonths = 6 | 12;

/** Resolve `months` query to 6 or 12 (default 12). */
export function parseAnalyticsMonths(raw: string | undefined): AnalyticsMonths {
  return raw === "6" ? 6 : 12;
}

/** Last `count` Lisbon calendar months as `YYYY-MM`, oldest first (includes current). */
export function monthWindowKeys(count: AnalyticsMonths, now = new Date()): string[] {
  const { year, month } = lisbonDate(now);
  const keys: string[] = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    let y = year;
    let m = month - i;
    while (m < 1) {
      m += 12;
      y -= 1;
    }
    keys.push(`${y}-${String(m).padStart(2, "0")}`);
  }
  return keys;
}

/** First calendar day of a `YYYY-MM` period. */
export function monthStartIso(period: string): string {
  return `${period}-01`;
}

/** Exclusive end date (first day of next month) for a `YYYY-MM` period. */
export function monthEndExclusiveIso(period: string): string {
  const [ys, ms] = period.split("-");
  const year = Number(ys);
  const month = Number(ms);
  if (month === 12) return `${year + 1}-01-01`;
  return `${year}-${String(month + 1).padStart(2, "0")}-01`;
}

/** On-time rate: paid-on-time / (paid-on-time + overdue). Null when no sample. */
export function onTimePaymentRate(
  paidOnTimeCount: number,
  overdueCount: number,
): number | null {
  const denom = paidOnTimeCount + overdueCount;
  if (denom <= 0) return null;
  return Math.round((1000 * paidOnTimeCount) / denom) / 10;
}
