import { describe, expect, it } from "vitest";
import { DEFAULT_NAV_LINKS } from "./site-content";
import { LANGUAGE_SWITCHER_PX, desktopNavBreakpoint, estimateNavWidth } from "./nav-layout";

describe("public header breakpoint", () => {
  it("all ten default links (every module on) switch to the full nav only at xl", () => {
    const labels = DEFAULT_NAV_LINKS.map((l) => l.label);
    expect(labels).toHaveLength(10);
    expect(desktopNavBreakpoint(labels)).toBe("xl");
    expect(estimateNavWidth(labels)).toBeLessThanOrEqual(1240);
    expect(desktopNavBreakpoint(labels, LANGUAGE_SWITCHER_PX)).toBe("xl");
  });

  it("a short menu shows the full nav from lg", () => {
    expect(desktopNavBreakpoint(["Início", "Horários", "Contactos"])).toBe("lg");
  });

  it("a menu too long for any width keeps the drawer everywhere", () => {
    const many = Array.from({ length: 16 }, (_, i) => `Secção longa ${i}`);
    expect(desktopNavBreakpoint(many)).toBe("never");
  });
});
