import { describe, expect, it } from "vitest";
import { slugify } from "@vh/shared";
import { ASSOCIATION_MENU_SEED } from "./association-menu-seed";

describe("ASSOCIATION_MENU_SEED", () => {
  it("has unique slugs that match the category names and fit the columns", () => {
    const slugs = ASSOCIATION_MENU_SEED.map((c) => c.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const category of ASSOCIATION_MENU_SEED) {
      expect(category.slug).toBe(slugify(category.name));
      expect(category.name.length).toBeLessThanOrEqual(80);
      expect((category.subtitle ?? "").length).toBeLessThanOrEqual(160);
      expect(category.items.length).toBeGreaterThan(0);
    }
  });

  it("uses whole, non-negative cents and short names", () => {
    for (const item of ASSOCIATION_MENU_SEED.flatMap((c) => c.items)) {
      expect(Number.isInteger(item.priceCents)).toBe(true);
      expect(item.priceCents).toBeGreaterThanOrEqual(0);
      expect(item.name.length).toBeLessThanOrEqual(140);
    }
  });

  it("keeps the mockup examples, with the duck rice sold out", () => {
    const items = ASSOCIATION_MENU_SEED.flatMap((c) => c.items);
    expect(items.find((i) => i.name === "Prego em prato")?.priceCents).toBe(1150);
    expect(items.find((i) => i.name === "Francesinha à Associação")?.priceCents).toBe(1500);
    expect(items.find((i) => i.name === "Arroz de pato à antiga")?.available).toBe(false);
    expect(items).toHaveLength(11);
  });
});
