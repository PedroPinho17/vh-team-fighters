import { periodLabelPt } from "@vh/shared";
import { currentLisbonMonth, currentPeriodYear } from "@/lib/billing";

/** Billing period filter: `YYYY-MM`, `YYYY`, or empty («Todos»). */
export type MonthPeriodValue = string;

const MONTH_RE = /^(\d{4})-(\d{2})$/;
const YEAR_RE = /^(\d{4})$/;

const MONTHS_PT = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
] as const;

/** Visible label for the period control (admin always pt-PT). */
export function formatMonthPeriodLabel(value: MonthPeriodValue): string {
  const trimmed = value.trim();
  if (!trimmed) return "Todos os períodos";
  if (YEAR_RE.test(trimmed) && !MONTH_RE.test(trimmed)) return `Ano de ${trimmed}`;
  if (MONTH_RE.test(trimmed)) {
    const label = periodLabelPt(trimmed);
    return label.charAt(0).toUpperCase() + label.slice(1);
  }
  return trimmed;
}

/** Normalize typed / pasted input to YYYY-MM, YYYY, or "". */
export function parseMonthPeriodInput(raw: string): MonthPeriodValue {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const month = MONTH_RE.exec(trimmed);
  if (month) {
    const m = Number(month[2]);
    if (m >= 1 && m <= 12) return `${month[1]}-${month[2]}`;
    return "";
  }
  if (YEAR_RE.test(trimmed)) return trimmed;
  return "";
}

export function isValidMonthPeriod(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (YEAR_RE.test(trimmed) && !MONTH_RE.test(trimmed)) return true;
  const month = MONTH_RE.exec(trimmed);
  if (!month) return false;
  const m = Number(month[2]);
  return m >= 1 && m <= 12;
}

export type PeriodQuickRange = "month" | "year" | "all";

export function periodQuickValue(kind: PeriodQuickRange, now = new Date()): MonthPeriodValue {
  if (kind === "month") return currentLisbonMonth(now);
  if (kind === "year") return currentPeriodYear(now);
  return "";
}

export function periodQuickKind(value: MonthPeriodValue, now = new Date()): PeriodQuickRange | null {
  const trimmed = value.trim();
  if (!trimmed) return "all";
  if (trimmed === currentLisbonMonth(now)) return "month";
  if (trimmed === currentPeriodYear(now)) return "year";
  return null;
}

export function monthOptions(): ReadonlyArray<{ value: string; label: string }> {
  return MONTHS_PT.map((label, i) => ({
    value: String(i + 1).padStart(2, "0"),
    label: label.charAt(0).toUpperCase() + label.slice(1),
  }));
}

export function yearOptions(centerYear: number, span = 6): number[] {
  const years: number[] = [];
  for (let y = centerYear - span; y <= centerYear + 1; y++) years.push(y);
  return years;
}

export function splitMonthPeriod(value: MonthPeriodValue): { year: number; month: string } | null {
  const m = MONTH_RE.exec(value.trim());
  if (!m) return null;
  return { year: Number(m[1]), month: m[2] };
}
