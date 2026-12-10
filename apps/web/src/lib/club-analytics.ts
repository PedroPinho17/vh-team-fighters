import { formatCentsAsEuros, formatCurrency, formatNumber, formatPercent } from "@vh/shared";

export type AnalyticsMonths = 6 | 12;

export type ClubAnalyticsKpis = {
  activeAthletes: number;
  activeAthletesDelta: number;
  revenueCollectedCents: number;
  onTimePaymentRate: number | null;
  pendingOverdueCents: number;
};

export type AthleteGrowthPoint = {
  period: string;
  newAthletes: number;
  activeCumulative: number;
};

export type RevenueBreakdownPoint = {
  period: string;
  paidCents: number;
  pendingCents: number;
  overdueCents: number;
};

export type ModalityShare = {
  name: string;
  count: number;
  percent: number;
};

export type RetentionBreakdown = {
  active: number;
  inactive: number;
  suspended: number;
  enrollmentsConverted: number;
  enrollmentsPending: number;
};

export type ClubAnalytics = {
  months: AnalyticsMonths;
  currentPeriod: string;
  kpis: ClubAnalyticsKpis;
  athleteGrowth: AthleteGrowthPoint[];
  revenueBreakdown: RevenueBreakdownPoint[];
  athletesByModality: ModalityShare[];
  retention: RetentionBreakdown;
};

export function analyticsPath(months: AnalyticsMonths): string {
  return `/api/admin/analytics/club?months=${months}`;
}

export function formatDelta(delta: number): string {
  if (delta > 0) return `+${delta}`;
  return String(delta);
}

export function formatRate(rate: number | null): string {
  if (rate == null) return "—";
  return formatPercent(rate, { alreadyPercent: true, maximumFractionDigits: 1 });
}

export function formatEuroKpi(cents: number): string {
  return formatCurrency(cents);
}

/** Compact axis label from `YYYY-MM` → `MM/AA`. */
export function shortMonthLabel(period: string): string {
  const [ys, ms] = period.split("-");
  if (!ys || !ms || ys.length < 4) return period;
  return `${ms}/${ys.slice(2)}`;
}

export function formatSharePercent(percent: number): string {
  return `${formatNumber(percent, { maximumFractionDigits: 1 })} %`;
}

export function hasAnalyticsData(data: ClubAnalytics): boolean {
  return (
    data.kpis.activeAthletes > 0 ||
    data.kpis.revenueCollectedCents > 0 ||
    data.kpis.pendingOverdueCents > 0 ||
    data.athleteGrowth.some((p) => p.newAthletes > 0) ||
    data.athletesByModality.length > 0 ||
    data.retention.enrollmentsPending > 0 ||
    data.retention.enrollmentsConverted > 0
  );
}

/** Kept for tests that assert the plain euro digits without the currency symbol. */
export function formatEuroDigits(cents: number): string {
  return formatCentsAsEuros(cents);
}
