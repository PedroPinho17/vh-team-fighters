import { describe, expect, it } from "vitest";
import { RELATIVE_DATES_RULE, todayLine } from "./today-line";

describe("todayLine", () => {
  it("gives the Lisbon calendar day and weekday", () => {
    expect(todayLine(new Date("2026-12-14T10:00:00Z"))).toBe("Hoje é segunda-feira, 2026-12-14 (hora de Lisboa).");
    // 23:30 UTC on 30 June is already 1 July in Lisbon (summer time).
    expect(todayLine(new Date("2026-06-30T23:30:00Z"))).toBe("Hoje é quarta-feira, 2026-07-01 (hora de Lisboa).");
  });

  it("uses the current date by default", () => {
    expect(todayLine()).toMatch(/^Hoje é .+, \d{4}-\d{2}-\d{2} \(hora de Lisboa\)\.$/);
    expect(RELATIVE_DATES_RULE).toMatch(/anterior a hoje/);
  });
});
