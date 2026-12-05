import { describe, expect, it } from "vitest";
import { calculateMonthlyFeeCents } from "@vh/shared";

const striking = {
  id: "pg_striking",
  monthlyPriceCents: 3500,
  addOnPriceCents: null as number | null,
};
const jiuJitsu = {
  id: "pg_jiujitsu",
  monthlyPriceCents: 1500,
  addOnPriceCents: 1500,
};

describe("calculateMonthlyFeeCents", () => {
  it("returns 0 with no groups", () => {
    expect(calculateMonthlyFeeCents([]).suggestedAmountCents).toBe(0);
  });

  it("uses monthlyPriceCents for a single group", () => {
    const r = calculateMonthlyFeeCents([striking]);
    expect(r.suggestedAmountCents).toBe(3500);
    expect(r.primaryGroupId).toBe("pg_striking");
  });

  it("charges primary + add-on for two groups (Striking + Jiu Jitsu = 50 €)", () => {
    const r = calculateMonthlyFeeCents([striking, jiuJitsu]);
    expect(r.suggestedAmountCents).toBe(5000);
    expect(r.primaryGroupId).toBe("pg_striking");
  });

  it("deduplicates the same group from multiple modalities", () => {
    const r = calculateMonthlyFeeCents([striking, striking, striking]);
    expect(r.suggestedAmountCents).toBe(3500);
  });

  it("falls back to monthlyPriceCents when addOn is null on secondary", () => {
    const other = { id: "pg_other", monthlyPriceCents: 2000, addOnPriceCents: null };
    const r = calculateMonthlyFeeCents([striking, other]);
    expect(r.suggestedAmountCents).toBe(5500);
  });

  it("ignores inactive groups", () => {
    const r = calculateMonthlyFeeCents([striking, { ...jiuJitsu, active: false }]);
    expect(r.suggestedAmountCents).toBe(3500);
  });

  it("flags missing price group when modalities have no mapping", () => {
    const r = calculateMonthlyFeeCents([], { modalitiesWithoutGroup: 2 });
    expect(r.suggestedAmountCents).toBe(0);
    expect(r.missingPriceGroup).toBe(true);
  });
});
