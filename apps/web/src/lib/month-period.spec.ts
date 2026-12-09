import { describe, expect, it } from "vitest";
import {
  formatMonthPeriodLabel,
  parseMonthPeriodInput,
  periodQuickKind,
  periodQuickValue,
  isValidMonthPeriod,
} from "./month-period";

describe("month period helpers", () => {
  it("formats YYYY-MM in pt-PT", () => {
    expect(formatMonthPeriodLabel("2026-12")).toBe("dezembro de 2026");
    expect(formatMonthPeriodLabel("2026-01")).toBe("janeiro de 2026");
    expect(formatMonthPeriodLabel("2026")).toBe("Ano de 2026");
    expect(formatMonthPeriodLabel("")).toBe("Todos os períodos");
  });

  it("parses typed periods and rejects invalid months", () => {
    expect(parseMonthPeriodInput("2026-12")).toBe("2026-12");
    expect(parseMonthPeriodInput("2026")).toBe("2026");
    expect(parseMonthPeriodInput("")).toBe("");
    expect(parseMonthPeriodInput("2026-13")).toBe("");
    expect(isValidMonthPeriod("2026-12")).toBe(true);
    expect(isValidMonthPeriod("2026-00")).toBe(false);
    expect(isValidMonthPeriod("")).toBe(true);
  });

  it("resolves quick ranges against Lisbon current month", () => {
    const now = new Date("2026-12-09T15:00:00Z");
    expect(periodQuickValue("month", now)).toMatch(/^\d{4}-\d{2}$/);
    expect(periodQuickValue("year", now)).toBe("2026");
    expect(periodQuickValue("all", now)).toBe("");
    expect(periodQuickKind("", now)).toBe("all");
    expect(periodQuickKind(periodQuickValue("month", now), now)).toBe("month");
    expect(periodQuickKind(periodQuickValue("year", now), now)).toBe("year");
  });
});
