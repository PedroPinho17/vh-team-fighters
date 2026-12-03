import { describe, expect, it } from "vitest";
import {
  billingCycleLabel,
  canAccessBillingNav,
  currentPeriodMonth,
  currentPeriodYear,
  eurosInputToCents,
  formatDatePt,
  formatPlanPrice,
  MEMBER_STATUS_LABEL,
  CHARGE_STATUS_LABEL,
} from "./billing";

describe("formatPlanPrice", () => {
  it("formats monthly prices without trailing ,00 when whole euros", () => {
    expect(formatPlanPrice(3500, "MONTHLY")).toBe("35 €/mês");
  });

  it("keeps cents when present", () => {
    expect(formatPlanPrice(3599, "MONTHLY")).toBe("35,99 €/mês");
  });

  it("formats annual cycle", () => {
    expect(formatPlanPrice(12000, "ANNUAL")).toBe("120 €/ano");
  });
});

describe("eurosInputToCents", () => {
  it("parses pt-PT decimal commas without float drift", () => {
    expect(eurosInputToCents("35")).toBe(3500);
    expect(eurosInputToCents("35,50")).toBe(3550);
    expect(eurosInputToCents("1.234,56")).toBe(123456);
  });

  it("rejects invalid input", () => {
    expect(eurosInputToCents("abc")).toBeNull();
    expect(eurosInputToCents("12,345")).toBeNull();
  });
});

describe("labels and periods", () => {
  it("maps member/charge statuses in pt-PT", () => {
    expect(MEMBER_STATUS_LABEL.ACTIVE).toBe("Ativo");
    expect(MEMBER_STATUS_LABEL.PAUSED).toBe("Em pausa");
    expect(MEMBER_STATUS_LABEL.LEFT).toBe("Saiu");
    expect(CHARGE_STATUS_LABEL.PENDING).toBe("Pendente");
    expect(CHARGE_STATUS_LABEL.PAID).toBe("Pago");
    expect(CHARGE_STATUS_LABEL.PARTIAL).toBe("Parcial");
    expect(CHARGE_STATUS_LABEL.WAIVED).toBe("Isento");
  });

  it("labels billing cycles", () => {
    expect(billingCycleLabel("MONTHLY")).toBe("mensal");
    expect(billingCycleLabel("ANNUAL")).toBe("anual");
  });

  it("builds current period strings", () => {
    const fixed = new Date(Date.UTC(2026, 2, 3));
    expect(currentPeriodMonth(fixed)).toBe("2026-03");
    expect(currentPeriodYear(fixed)).toBe("2026");
  });

  it("formats ISO dates as pt-PT", () => {
    expect(formatDatePt("2026-03-15")).toBe("15/03/2026");
    expect(formatDatePt(null)).toBe("—");
  });
});

describe("canAccessBillingNav", () => {
  it("allows ADMIN when payments or membership is on", () => {
    expect(canAccessBillingNav("ADMIN", { payments: true, membership: false })).toBe(true);
    expect(canAccessBillingNav("SUPER_ADMIN", { payments: false, membership: true })).toBe(true);
  });

  it("blocks EDITOR and disabled modules", () => {
    expect(canAccessBillingNav("EDITOR", { payments: true, membership: true })).toBe(false);
    expect(canAccessBillingNav("ADMIN", { payments: false, membership: false })).toBe(false);
  });
});
