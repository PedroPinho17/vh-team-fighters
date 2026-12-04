import { describe, expect, it } from "vitest";
import {
  DEFAULT_HOME_SECTION_ORDER,
  moveHomeSection,
  normalizeHomeSectionOrder,
  normalizeHomeSectionVisibility,
} from "./home-sections";

describe("home sections", () => {
  it("fills missing keys and drops unknowns from order", () => {
    expect(normalizeHomeSectionOrder(["faq", "unknown", "club"])).toEqual([
      "faq",
      "club",
      ...DEFAULT_HOME_SECTION_ORDER.filter((k) => k !== "faq" && k !== "club"),
    ]);
  });

  it("merges visibility with defaults", () => {
    expect(normalizeHomeSectionVisibility({ faq: false, bogus: true } as never).faq).toBe(false);
    expect(normalizeHomeSectionVisibility(null).club).toBe(true);
  });

  it("moves sections up and down without wrapping", () => {
    const order = normalizeHomeSectionOrder(["club", "modalities", "schedule"]);
    expect(moveHomeSection(order, "club", -1)[0]).toBe("club");
    expect(moveHomeSection(order, "club", 1)[0]).toBe("modalities");
  });
});
