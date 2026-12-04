import { describe, expect, it } from "vitest";
import { LANGUAGE_SWITCHER_PX, desktopNavBreakpoint, estimateNavWidth } from "./nav-layout";

describe("public header breakpoint", () => {
  it("six compact top-level labels fit from lg with room for the language switcher", () => {
    const labels = ["Início", "O Clube", "Modalidades", "Horários", "Novidades", "Contactos"];
    expect(desktopNavBreakpoint(labels)).toBe("lg");
    expect(estimateNavWidth(labels) + LANGUAGE_SWITCHER_PX).toBeLessThanOrEqual(1280 - 40);
  });

  it("a short menu shows the full nav from lg", () => {
    expect(desktopNavBreakpoint(["Início", "Horários", "Contactos"])).toBe("lg");
  });

  it("a menu too long for any width keeps the drawer everywhere", () => {
    const many = Array.from({ length: 16 }, (_, i) => `Secção longa ${i}`);
    expect(desktopNavBreakpoint(many)).toBe("never");
  });
});
