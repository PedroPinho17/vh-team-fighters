import { describe, expect, it } from "vitest";
import { isValidPhone, normalizePhone, stripPhoneDecoration } from "./pt-phone";

describe("isValidPhone", () => {
  it("allows blank optional values", () => {
    expect(isValidPhone(null)).toBe(true);
    expect(isValidPhone("")).toBe(true);
    expect(isValidPhone("   ")).toBe(true);
  });

  it("accepts Portuguese mobiles and landlines", () => {
    expect(isValidPhone("912 345 678")).toBe(true);
    expect(isValidPhone("92-345-6789")).toBe(true);
    expect(isValidPhone("(93) 123 4567")).toBe(true);
    expect(isValidPhone("961234567")).toBe(true);
    expect(isValidPhone("212345678")).toBe(true);
    expect(isValidPhone("+351912345678")).toBe(true);
    expect(isValidPhone("00351912345678")).toBe(true);
  });

  it("rejects malformed Portuguese numbers", () => {
    expect(isValidPhone("91234567")).toBe(false);
    expect(isValidPhone("9123456789")).toBe(false);
    expect(isValidPhone("951234567")).toBe(false);
    expect(isValidPhone("012345678")).toBe(false);
    expect(isValidPhone("+35191234567")).toBe(false);
    expect(isValidPhone("+351951234567")).toBe(false);
  });

  it("accepts other international E.164 numbers", () => {
    expect(isValidPhone("+441234567890")).toBe(true);
    expect(isValidPhone("00441234567890")).toBe(true);
    expect(isValidPhone("+12025550123")).toBe(true);
  });

  it("rejects too-short or garbage international input", () => {
    expect(isValidPhone("+1234567")).toBe(false);
    expect(isValidPhone("++351912345678")).toBe(false);
    expect(isValidPhone("abc")).toBe(false);
  });
});

describe("normalizePhone", () => {
  it("strips decoration and keeps a leading + for international", () => {
    expect(stripPhoneDecoration("(91) 234-5678")).toBe("912345678");
    expect(normalizePhone("912 345 678")).toBe("912345678");
    expect(normalizePhone("+351 912 345 678")).toBe("+351912345678");
    expect(normalizePhone("")).toBeNull();
    expect(normalizePhone("951234567")).toBeNull();
  });
});
