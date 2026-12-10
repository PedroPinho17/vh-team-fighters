import { describe, expect, it } from "vitest";
import { BadRequestException } from "@nestjs/common";
import { BillingCycle, ChargeKind, ChargeStatus, PlanKind } from "@vh/database";
import {
  assertPeriodMatchesCycle,
  buildCsv,
  chargeStatusFromPaid,
  csvSafeCell,
  dueDateFromPeriod,
  formatEurosCsv,
  formatEurosPlain,
  isChargeOverdue,
  isOneOffPeriod,
  isValidIsoDate,
  lisbonDate,
  moduleKeyForKind,
  newOneOffPeriod,
  parsePaidAt,
  parsePeriod,
  prorateMonthlyCents,
  remainingCents,
  todayLisbonDateString,
  todayUtcDateString,
} from "./billing.utils";
import { escapeLike, parseBool, parsePagination } from "./pagination";

describe("one-off periods, ISO dates and paidAt", () => {
  it("newOneOffPeriod fits varchar(10), is unique-ish and never parses as a real period", () => {
    const a = newOneOffPeriod();
    const b = newOneOffPeriod();
    expect(a).toHaveLength(10);
    expect(a).not.toBe(b);
    expect(isOneOffPeriod(a)).toBe(true);
    expect(() => parsePeriod(a)).toThrow(BadRequestException);
    expect(isOneOffPeriod("2026-03")).toBe(false);
    expect(isOneOffPeriod("2026")).toBe(false);
  });

  it("isValidIsoDate accepts only real calendar days", () => {
    expect(isValidIsoDate("2026-02-28")).toBe(true);
    expect(isValidIsoDate("2028-02-29")).toBe(true);
    expect(isValidIsoDate("2026-02-29")).toBe(false);
    expect(isValidIsoDate("2026-13-01")).toBe(false);
    expect(isValidIsoDate("2026-3-1")).toBe(false);
    expect(isValidIsoDate("")).toBe(false);
  });

  it("parsePaidAt rejects invalid dates and dates beyond one day ahead", () => {
    expect(parsePaidAt("2026-01-05").toISOString()).toBe("2026-01-05T00:00:00.000Z");
    expect(() => parsePaidAt("ontem")).toThrow(BadRequestException);
    expect(() => parsePaidAt(new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString())).toThrow(
      BadRequestException,
    );
    expect(() => parsePaidAt(new Date(Date.now() + 3600 * 1000).toISOString())).not.toThrow();
  });
});

describe("billing.utils", () => {
  it("todayUtcDateString formats as YYYY-MM-DD in UTC", () => {
    expect(todayUtcDateString(new Date("2026-03-09T23:59:59Z"))).toBe("2026-03-09");
  });

  describe("isChargeOverdue", () => {
    it("is overdue only for unpaid charges past the due date", () => {
      expect(isChargeOverdue(ChargeStatus.PENDING, "2026-03-01", "2026-03-02")).toBe(true);
      expect(isChargeOverdue(ChargeStatus.PARTIAL, "2026-03-01", "2026-03-02")).toBe(true);
      expect(isChargeOverdue(ChargeStatus.PAID, "2026-03-01", "2026-03-02")).toBe(false);
      expect(isChargeOverdue(ChargeStatus.WAIVED, "2026-03-01", "2026-03-02")).toBe(false);
    });

    it("is not overdue on the due date itself or before", () => {
      expect(isChargeOverdue(ChargeStatus.PENDING, "2026-03-02", "2026-03-02")).toBe(false);
      expect(isChargeOverdue(ChargeStatus.PENDING, "2026-03-03", "2026-03-02")).toBe(false);
    });

    it("honours grace days after the due date", () => {
      expect(isChargeOverdue(ChargeStatus.PENDING, "2026-03-08", "2026-03-10", 3)).toBe(false);
      expect(isChargeOverdue(ChargeStatus.PENDING, "2026-03-08", "2026-03-12", 3)).toBe(true);
    });
  });

  it("remainingCents never goes negative", () => {
    expect(remainingCents(3000, 1000)).toBe(2000);
    expect(remainingCents(3000, 3000)).toBe(0);
    expect(remainingCents(3000, 4000)).toBe(0);
  });

  it("chargeStatusFromPaid maps paid totals to a status", () => {
    expect(chargeStatusFromPaid(3000, 0)).toBe(ChargeStatus.PENDING);
    expect(chargeStatusFromPaid(3000, 1)).toBe(ChargeStatus.PARTIAL);
    expect(chargeStatusFromPaid(3000, 3000)).toBe(ChargeStatus.PAID);
    expect(chargeStatusFromPaid(0, 0)).toBe(ChargeStatus.PAID);
  });

  describe("parsePeriod", () => {
    it("classifies monthly and annual periods", () => {
      expect(parsePeriod("2026-03")).toMatchObject({
        cycle: BillingCycle.MONTHLY,
        year: 2026,
        month: 3,
      });
      expect(parsePeriod("2026")).toMatchObject({
        cycle: BillingCycle.ANNUAL,
        year: 2026,
        month: null,
      });
    });

    it.each(["2026-13", "2026-00", "26-01", "2026-1", "abc", ""])("rejects %j", (value) => {
      expect(() => parsePeriod(value)).toThrow(BadRequestException);
    });
  });

  describe("dueDateFromPeriod", () => {
    it("builds monthly and annual due dates", () => {
      expect(dueDateFromPeriod("2026-03", 8, BillingCycle.MONTHLY)).toBe("2026-03-08");
      expect(dueDateFromPeriod("2026", 15, BillingCycle.ANNUAL)).toBe("2026-01-15");
    });

    it("clamps the due day to 1..28", () => {
      expect(dueDateFromPeriod("2026-02", 31, BillingCycle.MONTHLY)).toBe("2026-02-28");
      expect(dueDateFromPeriod("2026-02", 0, BillingCycle.MONTHLY)).toBe("2026-02-01");
    });

    it("rejects a period that does not match the plan cycle", () => {
      expect(() => dueDateFromPeriod("2026", 8, BillingCycle.MONTHLY)).toThrow(
        BadRequestException,
      );
      expect(() => assertPeriodMatchesCycle("2026-03", BillingCycle.ANNUAL)).toThrow(
        BadRequestException,
      );
    });
  });

  it("moduleKeyForKind maps plan and charge kinds to module flags", () => {
    expect(moduleKeyForKind(PlanKind.TRAINING)).toBe("payments");
    expect(moduleKeyForKind(PlanKind.MEMBERSHIP)).toBe("membership");
    expect(moduleKeyForKind(ChargeKind.MONTHLY)).toBe("payments");
    expect(moduleKeyForKind(ChargeKind.REGISTRATION)).toBe("payments");
    expect(moduleKeyForKind(ChargeKind.MEMBERSHIP)).toBe("membership");
  });

  describe("CSV", () => {
    it("csvSafeCell neutralizes formula injection and quotes specials", () => {
      expect(csvSafeCell("=1+1")).toBe(`"'=1+1"`);
      expect(csvSafeCell("+351")).toBe(`"'+351"`);
      expect(csvSafeCell("a;b")).toBe('"a;b"');
      expect(csvSafeCell('say "hi"')).toBe('"say ""hi"""');
      expect(csvSafeCell(null)).toBe("");
      expect(csvSafeCell(12)).toBe("12");
    });

    it.each([
      [" =1+1", `"' =1+1"`],
      ["   @SUM(A1)", `"'   @SUM(A1)"`],
      [" =1+1", `"' =1+1"`],
      ["   -2+3", `"'   -2+3"`],
      ["\t=1", `"'\t=1"`],
      [" +351 912", `"' +351 912"`],
    ])("neutralizes formulas behind leading spaces / NBSP: %j", (input, output) => {
      expect(csvSafeCell(input)).toBe(output);
    });

    it.each(["Ana Silva", " Ana", "a=b", "1-2", "email@x.pt"])(
      "leaves ordinary text alone: %j",
      (input) => {
        expect(csvSafeCell(input)).toBe(input);
      },
    );

    it("buildCsv uses a UTF-8 BOM, semicolons and CRLF", () => {
      const csv = buildCsv(["Nome", "Valor"], [["Ana", "30,00"]]);
      expect(csv.startsWith("\uFEFF")).toBe(true);
      expect(csv).toBe("\uFEFFNome;Valor\r\nAna;30,00\r\n");
    });

    it("formatEurosCsv uses a decimal comma", () => {
      expect(formatEurosCsv(3000)).toBe("30,00");
      expect(formatEurosCsv(1205)).toBe("12,05");
      expect(formatEurosCsv(5)).toBe("0,05");
    });
  });
});

describe("pagination helpers", () => {
  it("parsePagination applies defaults and bounds", () => {
    expect(parsePagination()).toEqual({ page: 1, limit: 25, skip: 0 });
    expect(parsePagination("3", "10")).toEqual({ page: 3, limit: 10, skip: 20 });
    expect(parsePagination("0", "-5")).toEqual({ page: 1, limit: 25, skip: 0 });
    expect(parsePagination("1", "9999").limit).toBe(100);
    expect(parsePagination("abc", "x")).toEqual({ page: 1, limit: 25, skip: 0 });
  });

  it("escapeLike escapes wildcard characters", () => {
    expect(escapeLike("50%_off\\")).toBe("50\\%\\_off\\\\");
  });

  it("parseBool", () => {
    expect(parseBool(undefined)).toBeUndefined();
    expect(parseBool("")).toBeUndefined();
    expect(parseBool("true")).toBe(true);
    expect(parseBool("1")).toBe(true);
    expect(parseBool("false")).toBe(false);
  });

  it("formatEurosPlain formats cents without currency suffix", () => {
    expect(formatEurosPlain(3050)).toBe("30,50");
    expect(formatEurosPlain(0)).toBe("0,00");
  });
});

describe("lisbonDate / prorateMonthlyCents", () => {
  it("maps late-UTC instants across Lisbon calendar boundaries", () => {
    // 31 Mar 2026 23:30 UTC = 1 Apr 00:30 WEST (DST)
    expect(lisbonDate(new Date("2026-03-31T23:30:00.000Z"))).toMatchObject({
      ymd: "2026-04-01",
      yearMonth: "2026-04",
    });
    expect(todayLisbonDateString(new Date("2026-04-01T00:30:00.000Z"))).toBe("2026-04-01");

    // 31 Oct 2026 23:30 UTC = 31 Oct 23:30 WET (after DST ends) or 1 Nov depending —
    // Europe/Lisbon ends DST last Sunday of October 2026 (25 Oct); so 31 Oct 23:30 UTC = 31 Oct 23:30.
    expect(lisbonDate(new Date("2026-10-31T23:30:00.000Z")).ymd).toBe("2026-10-31");

    // 31 Dec 23:30 UTC → 31 Dec Lisbon (WET = UTC)
    expect(lisbonDate(new Date("2026-12-31T23:30:00.000Z")).ymd).toBe("2026-12-31");
    expect(lisbonDate(new Date("2027-01-01T00:30:00.000Z")).ymd).toBe("2027-01-01");
  });

  it("prorates remaining days including today", () => {
    // 1st of a 31-day month → full month
    expect(prorateMonthlyCents(3100, new Date("2026-03-01T12:00:00.000Z"))).toBe(3100);
    // 15th of March (31 days): remaining 17 days → round(3100 * 17/31)
    expect(prorateMonthlyCents(3100, new Date("2026-03-15T12:00:00.000Z"))).toBe(
      Math.round((3100 * 17) / 31),
    );
    // Last day → 1 day
    expect(prorateMonthlyCents(3100, new Date("2026-03-31T12:00:00.000Z"))).toBe(
      Math.round(3100 / 31),
    );
    // February non-leap 2026
    expect(prorateMonthlyCents(2800, new Date("2026-02-15T12:00:00.000Z"))).toBe(
      Math.round((2800 * 14) / 28),
    );
  });
});
