import { describe, expect, it } from "vitest";
import { lisbonTs } from "./lisbon-sql";

describe("lisbonTs", () => {
  it("reads the column as UTC first, then converts to Lisbon", () => {
    expect(lisbonTs('p."paidAt"')).toBe(`((p."paidAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Lisbon')`);
  });
});
