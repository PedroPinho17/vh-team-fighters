import { describe, expect, it } from "vitest";
import {
  analyticsPath,
  formatDelta,
  formatEuroKpi,
  formatRate,
  hasAnalyticsData,
  shortMonthLabel,
  type ClubAnalytics,
} from "./club-analytics";

const empty: ClubAnalytics = {
  months: 12,
  currentPeriod: "2026-03",
  kpis: {
    activeAthletes: 0,
    activeAthletesDelta: 0,
    revenueCollectedCents: 0,
    onTimePaymentRate: null,
    pendingOverdueCents: 0,
  },
  athleteGrowth: [],
  revenueBreakdown: [],
  athletesByModality: [],
  retention: {
    active: 0,
    inactive: 0,
    suspended: 0,
    enrollmentsConverted: 0,
    enrollmentsPending: 0,
  },
};

describe("club analytics helpers", () => {
  it("builds the API path and formats KPIs", () => {
    expect(analyticsPath(6)).toBe("/api/admin/analytics/club?months=6");
    expect(formatDelta(3)).toBe("+3");
    expect(formatDelta(-2)).toBe("-2");
    expect(formatRate(null)).toBe("—");
    expect(formatRate(87.5)).toMatch(/%/);
    expect(formatEuroKpi(4500)).toMatch(/€|EUR|450/);
    expect(shortMonthLabel("2026-03")).toBe("03/26");
  });

  it("detects empty vs populated analytics payloads", () => {
    expect(hasAnalyticsData(empty)).toBe(false);
    expect(
      hasAnalyticsData({
        ...empty,
        kpis: { ...empty.kpis, activeAthletes: 2 },
      }),
    ).toBe(true);
  });
});
