import { describe, expect, it } from "vitest";
import {
  monthEndExclusiveIso,
  monthStartIso,
  monthWindowKeys,
  onTimePaymentRate,
  parseAnalyticsMonths,
} from "./analytics.helpers";

describe("parseAnalyticsMonths", () => {
  it("accepts 6 and defaults everything else to 12", () => {
    expect(parseAnalyticsMonths("6")).toBe(6);
    expect(parseAnalyticsMonths("12")).toBe(12);
    expect(parseAnalyticsMonths(undefined)).toBe(12);
    expect(parseAnalyticsMonths("3")).toBe(12);
  });
});

describe("monthWindowKeys", () => {
  it("returns the last N Lisbon months including the current one", () => {
    const now = new Date("2026-03-15T12:00:00.000Z");
    expect(monthWindowKeys(6, now)).toEqual([
      "2025-10",
      "2025-11",
      "2025-12",
      "2026-01",
      "2026-02",
      "2026-03",
    ]);
    expect(monthWindowKeys(12, now)).toHaveLength(12);
    expect(monthWindowKeys(12, now)[0]).toBe("2025-04");
    expect(monthWindowKeys(12, now).at(-1)).toBe("2026-03");
  });
});

describe("month bounds", () => {
  it("computes inclusive start and exclusive end", () => {
    expect(monthStartIso("2026-12")).toBe("2026-12-01");
    expect(monthEndExclusiveIso("2026-12")).toBe("2027-01-01");
    expect(monthEndExclusiveIso("2026-01")).toBe("2026-02-01");
  });
});

describe("onTimePaymentRate", () => {
  it("returns null without a sample and rounds one decimal", () => {
    expect(onTimePaymentRate(0, 0)).toBeNull();
    expect(onTimePaymentRate(9, 1)).toBe(90);
    expect(onTimePaymentRate(1, 2)).toBe(33.3);
  });
});
