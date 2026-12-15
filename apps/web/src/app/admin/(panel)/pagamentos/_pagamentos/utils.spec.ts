import { describe, expect, it } from "vitest";
import type { ChargeRow } from "@/lib/billing";
import {
  chargesQueryString,
  chargesSummaryQuery,
  findUnpaidRegistration,
  payTotalCents,
} from "./utils";

const charge = (over: Partial<ChargeRow>): ChargeRow =>
  ({ id: "c1", memberId: "m1", kind: "MONTHLY", remainingCents: 3000, ...over }) as ChargeRow;

describe("chargesQueryString", () => {
  it("is empty with no filters", () => {
    expect(chargesQueryString({ period: " ", kind: "", status: "", overdueOnly: false, search: "" })).toBe("");
  });

  it("trims the period and search and adds each active filter", () => {
    expect(
      chargesQueryString({ period: " 2026-12 ", kind: "MONTHLY", status: "PENDING", overdueOnly: true, search: " Ana " }),
    ).toBe("period=2026-12&kind=MONTHLY&status=PENDING&overdueOnly=true&search=Ana");
  });
});

describe("chargesSummaryQuery", () => {
  it("keeps only the period and the kind", () => {
    expect(chargesSummaryQuery("", "")).toBe("");
    expect(chargesSummaryQuery(" 2026 ", "MEMBERSHIP")).toBe("period=2026&kind=MEMBERSHIP");
  });
});

describe("findUnpaidRegistration / payTotalCents", () => {
  const monthly = charge({});
  const registration = charge({ id: "r1", kind: "REGISTRATION", remainingCents: 2500 });
  const items = [
    monthly,
    charge({ id: "r0", kind: "REGISTRATION", remainingCents: 0 }),
    charge({ id: "x", memberId: "m2", kind: "REGISTRATION", remainingCents: 900 }),
    registration,
  ];

  it("finds another open registration charge of the same member", () => {
    expect(findUnpaidRegistration(items, monthly)).toBe(registration);
    expect(findUnpaidRegistration(items, registration)).toBeNull();
    expect(findUnpaidRegistration([monthly], monthly)).toBeNull();
  });

  it("adds the registration to the total only when included", () => {
    expect(payTotalCents(null, true, registration)).toBe(0);
    expect(payTotalCents(monthly, false, registration)).toBe(3000);
    expect(payTotalCents(monthly, true, null)).toBe(3000);
    expect(payTotalCents(monthly, true, registration)).toBe(5500);
  });
});
