import { describe, expect, it } from "vitest";
import { LANGUAGE_SWITCHER_PX, desktopNavBreakpoint, estimateNavWidth } from "./nav-layout";

describe("public header breakpoint", () => {
  it("seven compact top-level labels fit at 1280 with room for the language switcher", () => {
    const labels = [
      "Início",
      "O Clube",
      "Modalidades",
      "Horários",
      "Novidades",
      "Associação",
      "Contactos",
    ];
    expect(estimateNavWidth(labels) + LANGUAGE_SWITCHER_PX + 120).toBeLessThanOrEqual(1280 - 40);
    expect(desktopNavBreakpoint(labels, LANGUAGE_SWITCHER_PX)).not.toBe("never");
  });

  it("a short menu shows the full nav from lg", () => {
    expect(desktopNavBreakpoint(["Início", "Horários", "Contactos"])).toBe("lg");
  });

  it("a menu too long for any width keeps the drawer everywhere", () => {
    const many = Array.from({ length: 16 }, (_, i) => `Secção longa ${i}`);
    expect(desktopNavBreakpoint(many)).toBe("never");
  });
});
