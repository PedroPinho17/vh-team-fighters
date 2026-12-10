import { describe, expect, it } from "vitest";
import { digitsOnlyNif, isValidPtNif, normalizePtNif } from "./pt-nif";

describe("isValidPtNif", () => {
  it("allows blank optional values", () => {
    expect(isValidPtNif(null)).toBe(true);
    expect(isValidPtNif(undefined)).toBe(true);
    expect(isValidPtNif("")).toBe(true);
    expect(isValidPtNif("   ")).toBe(true);
  });

  it("accepts valid NIFs including spaced input", () => {
    expect(isValidPtNif("502757191")).toBe(true);
    expect(isValidPtNif("123456789")).toBe(true);
    expect(isValidPtNif("502 757 191")).toBe(true);
  });

  it("rejects wrong length, bad prefix and bad check digit", () => {
    expect(isValidPtNif("12345678")).toBe(false);
    expect(isValidPtNif("1234567890")).toBe(false);
    expect(isValidPtNif("012345678")).toBe(false);
    expect(isValidPtNif("502757192")).toBe(false);
    expect(isValidPtNif("ABCDEFGHI")).toBe(false);
  });
});

describe("normalizePtNif", () => {
  it("returns digits or null", () => {
    expect(normalizePtNif("502 757 191")).toBe("502757191");
    expect(normalizePtNif("  ")).toBeNull();
    expect(digitsOnlyNif("502 757 191")).toBe("502757191");
  });
});
