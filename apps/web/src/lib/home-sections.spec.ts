import { describe, expect, it } from "vitest";
import {
  DEFAULT_HOME_SECTION_ORDER,
  moveHomeSection,
  normalizeHomeSectionOrder,
  normalizeHomeSectionVisibility,
  shouldRenderHomeSection,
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

  describe("shouldRenderHomeSection", () => {
    const visibility = normalizeHomeSectionVisibility({ faq: false });

    it("does not show a hidden section even when it has content", () => {
      expect(shouldRenderHomeSection(visibility, "faq", true)).toBe(false);
    });

    it("does not show a visible section that is empty", () => {
      expect(shouldRenderHomeSection(visibility, "club", false)).toBe(false);
    });

    it("shows a visible section with content", () => {
      expect(shouldRenderHomeSection(visibility, "club", true)).toBe(true);
    });

    it("does not show a hidden, empty section", () => {
      expect(shouldRenderHomeSection(visibility, "faq", false)).toBe(false);
    });
  });

  it("moves sections up and down without wrapping", () => {
    const order = normalizeHomeSectionOrder(["club", "modalities", "schedule"]);
    expect(moveHomeSection(order, "club", -1)[0]).toBe("club");
    expect(moveHomeSection(order, "club", 1)[0]).toBe("modalities");
  });
});
