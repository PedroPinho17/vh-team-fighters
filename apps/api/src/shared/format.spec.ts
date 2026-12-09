import { describe, expect, it } from "vitest";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatMonth,
  formatNumber,
  formatPercent,
  formatRelativeTime,
  formatTime,
  formatWeekday,
  toValidDate,
  zonedDateParts,
} from "@vh/shared";

describe("toValidDate", () => {
  it("parses ISO calendar days at noon UTC", () => {
    const d = toValidDate("2026-03-29");
    expect(d?.toISOString()).toBe("2026-03-29T12:00:00.000Z");
  });

  it("rejects garbage", () => {
    expect(toValidDate("não-é-data")).toBeNull();
    expect(toValidDate("")).toBeNull();
    expect(toValidDate(null)).toBeNull();
  });
});

describe("formatDate / formatDateTime / formatTime (Europe/Lisbon)", () => {
  it("formats a civil day as dd/mm/yyyy", () => {
    expect(formatDate("2026-12-09")).toBe("09/12/2026");
  });

  it("formats date+time in 24h (Lisbon = UTC in winter)", () => {
    // Mainland Portugal is WET (UTC+0) in winter.
    const winter = new Date("2026-01-15T18:00:00.000Z");
    expect(formatDateTime(winter)).toMatch(/15\/01\/2026/);
    expect(formatDateTime(winter)).toMatch(/18:00/);
    expect(formatTime(winter)).toBe("18:00");
  });

  it("formats date+time with WEST offset in summer", () => {
    // 18:00 UTC = 19:00 Lisbon in summer (WEST).
    const summer = new Date("2026-07-15T18:00:00.000Z");
    expect(formatDateTime(summer)).toMatch(/15\/07\/2026/);
    expect(formatTime(summer)).toBe("19:00");
  });

  it("respects DST: spring forward 29 Mar 2026", () => {
    const after = new Date("2026-03-29T01:30:00.000Z");
    expect(formatTime(after)).toBe("02:30");
    expect(zonedDateParts(after)).toMatchObject({ day: 29, month: 3, hour: 2, minute: 30 });
  });

  it("respects DST: fall back 25 Oct 2026", () => {
    const after = new Date("2026-10-25T01:30:00.000Z");
    expect(formatTime(after)).toBe("01:30");
  });

  it("returns an em dash for invalid input", () => {
    expect(formatDate(null)).toBe("—");
    expect(formatDateTime("x")).toBe("—");
    expect(formatTime(undefined)).toBe("—");
  });
});

describe("formatMonth / formatWeekday", () => {
  it("formats month long in pt-PT", () => {
    expect(formatMonth("2026-12-09").toLowerCase()).toContain("dezembro");
    expect(formatMonth("2026-12-09")).toContain("2026");
  });

  it("formats weekday", () => {
    expect(formatWeekday("2026-12-09").toLowerCase()).toContain("quarta");
  });
});

describe("formatCurrency / formatNumber / formatPercent", () => {
  it("formats cents as EUR with a decimal comma and plain space", () => {
    expect(formatCurrency(3500)).toBe("35,00 €");
    expect(formatCurrency(5)).toBe("0,05 €");
  });

  it("formats numbers with pt grouping", () => {
    expect(formatNumber(1234.5)).toMatch(/^1[\s.]?234,5$/);
  });

  it("formats percentages", () => {
    // pt-PT Intl emits `15,5%` (no space before %).
    expect(formatPercent(0.155)).toBe("15,5%");
    expect(formatPercent(15.5, { alreadyPercent: true })).toBe("15,5%");
  });
});

describe("formatRelativeTime", () => {
  const now = new Date("2026-06-15T12:00:00.000Z");

  it("describes the past in pt-PT", () => {
    const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);
    const label = formatRelativeTime(twoDaysAgo, now).toLowerCase();
    // Engine may say «anteontem» (numeric:auto) or «há 2 dias».
    expect(label).toMatch(/anteontem|há 2 dias|2 days ago/);
  });

  it("describes the near future in pt-PT", () => {
    const inThreeHours = new Date(now.getTime() + 3 * 60 * 60 * 1000);
    const label = formatRelativeTime(inThreeHours, now).toLowerCase();
    expect(label).toMatch(/dentro de 3 horas|daqui a 3 horas|in 3 hours/);
  });
});

describe("zonedDateParts", () => {
  it("returns YYYY-MM and YMD in Lisbon", () => {
    const parts = zonedDateParts(new Date("2026-07-01T00:30:00.000Z"));
    expect(parts.ymd).toBe("2026-07-01");
    expect(parts.yearMonth).toBe("2026-07");
    expect(parts.hour).toBe(1);
  });
});

describe("parseEurosToCents (comma decimals)", () => {
  // Re-exported coverage lives in form-helpers.spec; keep a smoke here for the Part 1 brief.
  it("accepts 35,50 and 35.50", async () => {
    const { parseEurosToCents } = await import("@vh/shared");
    expect(parseEurosToCents("35,50")).toEqual({ ok: true, value: 3550 });
    expect(parseEurosToCents("35.50")).toEqual({ ok: true, value: 3550 });
  });
});
