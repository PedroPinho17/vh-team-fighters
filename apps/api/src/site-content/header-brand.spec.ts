import { describe, expect, it } from "vitest";
import {
  HEADER_BRAND_LINE1_DEFAULT,
  HEADER_BRAND_LINE2_DEFAULT,
  effectiveHeaderBrandLine,
  headerBrandAccessibleName,
  normalizeHeaderBrandLine,
} from "./header-brand";

describe("header-brand", () => {
  it("normalizes and caps length at 40", () => {
    expect(normalizeHeaderBrandLine("  VH TEAM  ")).toBe("VH TEAM");
    expect(normalizeHeaderBrandLine("x".repeat(50)).length).toBe(40);
    expect(normalizeHeaderBrandLine(null)).toBe("");
  });

  it("falls back to defaults for empty line 1", () => {
    expect(effectiveHeaderBrandLine("", HEADER_BRAND_LINE1_DEFAULT)).toBe(
      HEADER_BRAND_LINE1_DEFAULT,
    );
    expect(effectiveHeaderBrandLine("FIGHTERS", HEADER_BRAND_LINE2_DEFAULT)).toBe("FIGHTERS");
  });

  it("joins both lines for the accessible name", () => {
    expect(headerBrandAccessibleName()).toBe("VH TEAM FIGHTERS");
    expect(headerBrandAccessibleName("VH TEAM", "FIGHTERS")).toBe("VH TEAM FIGHTERS");
    expect(headerBrandAccessibleName("VH TEAM", "")).toBe("VH TEAM");
  });
});
