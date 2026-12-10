import { describe, expect, it } from "vitest";
import {
  HEADER_BRAND_LINE1_DEFAULT,
  HEADER_BRAND_LINE2_DEFAULT,
  headerBrandAccessibleName,
  resolveHeaderBrandLines,
} from "./header-brand";

describe("header-brand", () => {
  it("defaults to VH TEAM / FIGHTERS", () => {
    expect(resolveHeaderBrandLines()).toEqual({
      line1: HEADER_BRAND_LINE1_DEFAULT,
      line2: HEADER_BRAND_LINE2_DEFAULT,
    });
  });

  it("keeps an empty second line for single-line rendering", () => {
    expect(resolveHeaderBrandLines({ line1: "VH TEAM", line2: "" })).toEqual({
      line1: "VH TEAM",
      line2: "",
    });
    expect(resolveHeaderBrandLines({ line1: "VH TEAM", line2: "  " })).toEqual({
      line1: "VH TEAM",
      line2: "",
    });
  });

  it("builds the accessible name from both lines", () => {
    expect(headerBrandAccessibleName()).toBe("VH TEAM FIGHTERS");
    expect(headerBrandAccessibleName({ line1: "VH TEAM", line2: "" })).toBe("VH TEAM");
  });
});
