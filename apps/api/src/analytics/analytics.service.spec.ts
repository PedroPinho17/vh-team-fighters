import { beforeEach, describe, expect, it, vi } from "vitest";
import { AnalyticsService, buildEmptyClubAnalytics } from "./analytics.service";

function mockQb(result: unknown) {
  const qb: Record<string, unknown> = {};
  for (const m of [
    "select",
    "addSelect",
    "leftJoin",
    "innerJoin",
    "where",
    "andWhere",
    "setParameter",
    "groupBy",
    "addGroupBy",
    "having",
    "orderBy",
    "addOrderBy",
  ]) {
    qb[m] = vi.fn().mockReturnValue(qb);
  }
  qb.getRawOne = vi.fn().mockResolvedValue(Array.isArray(result) ? {} : (result ?? {}));
  qb.getRawMany = vi.fn().mockResolvedValue(Array.isArray(result) ? result : []);
  return qb;
}

describe("buildEmptyClubAnalytics", () => {
  it("fills zeroed series for the requested window", () => {
    const empty = buildEmptyClubAnalytics(6);
    expect(empty.months).toBe(6);
    expect(empty.athleteGrowth).toHaveLength(6);
    expect(empty.kpis.onTimePaymentRate).toBeNull();
  });
});

describe("AnalyticsService.getClubAnalytics", () => {
  let service: AnalyticsService;

  beforeEach(() => {
    const memberResults = [
      { count: "3" }, // joined this month
      { count: "1" }, // left/paused this month
      [
        { period: "2026-02", count: "2" },
        { period: "2026-03", count: "3" },
      ], // new by month
      [{ period: "2026-03", count: "1" }], // left by month
      [
        { status: "ACTIVE", count: "12" },
        { status: "PAUSED", count: "2" },
        { status: "LEFT", count: "4" },
      ], // status
      { count: "5" }, // converted enrollments
      { count: "8" }, // before window
    ];
    let memberCall = 0;
    const members = {
      count: vi.fn().mockResolvedValue(12),
      createQueryBuilder: vi.fn(() => mockQb(memberResults[memberCall++] ?? { count: "0" })),
    };

    const paymentResults = [
      { cents: "45000" },
      [
        { period: "2026-02", cents: "20000" },
        { period: "2026-03", cents: "45000" },
      ],
    ];
    let paymentCall = 0;
    const payments = {
      createQueryBuilder: vi.fn(() => mockQb(paymentResults[paymentCall++] ?? { cents: "0" })),
    };

    const chargeResults = [
      { paidOnTime: "8", overdue: "2" },
      { cents: "7500" },
      [{ period: "2026-03", pendingCents: "2000", overdueCents: "7500" }],
    ];
    let chargeCall = 0;
    const charges = {
      createQueryBuilder: vi.fn(() => mockQb(chargeResults[chargeCall++] ?? { cents: "0" })),
    };

    const modalities = {
      createQueryBuilder: vi.fn(() =>
        mockQb([
          { name: "Boxe", count: "8" },
          { name: "Muay Thai", count: "4" },
        ]),
      ),
    };

    const enrollments = {
      createQueryBuilder: vi.fn(() => mockQb({ count: "3" })),
    };

    service = new AnalyticsService(
      members as never,
      payments as never,
      charges as never,
      modalities as never,
      enrollments as never,
      { getSettings: vi.fn().mockResolvedValue({ graceDaysBeforeOverdue: 0 }) } as never,
    );
  });

  it("assembles KPIs, series and retention for a 6-month window", async () => {
    const now = new Date("2026-03-15T12:00:00.000Z");
    const result = await service.getClubAnalytics("6", now);

    expect(result.months).toBe(6);
    expect(result.currentPeriod).toBe("2026-03");
    expect(result.kpis).toEqual({
      activeAthletes: 12,
      activeAthletesDelta: 2,
      revenueCollectedCents: 45000,
      onTimePaymentRate: 80,
      pendingOverdueCents: 7500,
    });
    const march = result.athleteGrowth.find((p) => p.period === "2026-03");
    expect(march).toEqual({ period: "2026-03", newAthletes: 3, activeCumulative: 12 });
    expect(result.revenueBreakdown.find((p) => p.period === "2026-03")).toEqual({
      period: "2026-03",
      paidCents: 45000,
      pendingCents: 2000,
      overdueCents: 7500,
    });
    expect(result.athletesByModality).toEqual([
      { name: "Boxe", count: 8, percent: 66.7 },
      { name: "Muay Thai", count: 4, percent: 33.3 },
    ]);
    expect(result.retention).toEqual({
      active: 12,
      suspended: 2,
      inactive: 4,
      enrollmentsConverted: 5,
      enrollmentsPending: 3,
    });
  });

  it("defaults months to 12", async () => {
    const result = await service.getClubAnalytics(undefined, new Date("2026-03-15T12:00:00.000Z"));
    expect(result.months).toBe(12);
    expect(result.athleteGrowth).toHaveLength(12);
  });
});
