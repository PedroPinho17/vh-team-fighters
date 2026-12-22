import { describe, expect, it } from "vitest";
import {
  formatMenuPrice,
  formatMenuUpdated,
  menuDisplayUrl,
  menuInitials,
  menuPublicUrl,
  moveId,
  parseMenuTheme,
  sortMenuItems,
  isMenuSlug,
  menuCardCount,
  menuCardScale,
  menuCategoryPath,
  menuNeighbours,
  menuPrintCss,
  menuPrintFormat,
  menuQrFileName,
  menuSlugFromPath,
  MENU_PRINT_FORMATS,
  pickMenuCategory,
  visibleMenuCategories,
  type AdminMenuCategory,
  type AdminMenuItem,
  type PublicMenuCategory,
} from "./association-menu";

const pub = (slug: string, items = 1): PublicMenuCategory => ({
  id: slug,
  name: slug.toUpperCase(),
  subtitle: null,
  slug,
  compact: false,
  items: Array.from({ length: items }, (_, i) => ({
    id: `${slug}-${i}`,
    name: "x",
    description: null,
    priceCents: 100,
    imageUrl: null,
    available: true,
    featured: false,
  })),
});

describe("category routes", () => {
  it("accepts only clean slugs", () => {
    expect(isMenuSlug("sextas-feiras")).toBe(true);
    expect(isMenuSlug("Bebidas")).toBe(false);
    expect(isMenuSlug("../admin")).toBe(false);
    expect(isMenuSlug("a--b")).toBe(false);
    expect(isMenuSlug(42)).toBe(false);
    expect(isMenuSlug("a".repeat(81))).toBe(false);
  });

  it("builds paths, addresses and file names", () => {
    expect(menuCategoryPath("bebidas")).toBe("/associacao/ementa/bebidas");
    expect(menuCategoryPath("x y")).toBe("/associacao/ementa");
    expect(menuCategoryPath()).toBe("/associacao/ementa");
    expect(menuPublicUrl("https://site.pt/", "bebidas")).toBe("https://site.pt/associacao/ementa/bebidas");
    expect(menuQrFileName("bebidas")).toBe("ementa-qr-bebidas.svg");
    expect(menuQrFileName(null)).toBe("ementa-qr.svg");
  });

  it("reads the slug back from the address", () => {
    expect(menuSlugFromPath("/associacao/ementa/bebidas/")).toBe("bebidas");
    expect(menuSlugFromPath("/associacao/ementa")).toBeNull();
    expect(menuSlugFromPath("/associacao/ementa/%E0%A4%A")).toBeNull();
    expect(menuSlugFromPath("/associacao/ementa/Mau")).toBeNull();
    expect(menuSlugFromPath("/eventos/x")).toBeNull();
  });

  it("keeps categories with dishes and finds neighbours", () => {
    const all = [pub("a"), pub("vazia", 0), pub("b"), pub("c")];
    const visible = visibleMenuCategories(all);
    expect(visible.map((c) => c.slug)).toEqual(["a", "b", "c"]);
    expect(pickMenuCategory(visible, "b")?.slug).toBe("b");
    expect(pickMenuCategory(visible, "nada")?.slug).toBe("a");
    expect(pickMenuCategory([], "a")).toBeNull();
    expect(menuNeighbours(visible, "a")).toEqual({ previous: null, next: visible[1] });
    expect(menuNeighbours(visible, "b")).toEqual({ previous: visible[0], next: visible[2] });
    expect(menuNeighbours(visible, "c").next).toBeNull();
    expect(menuNeighbours(visible, "nada")).toEqual({ previous: null, next: null });
  });
});

describe("print formats", () => {
  it("has the six sizes with A6 as the fallback", () => {
    expect(MENU_PRINT_FORMATS.map((f) => f.key)).toEqual(["a4", "a5", "a6", "a7", "a4-4xa6", "a4-8xa7"]);
    expect(menuPrintFormat("nada").key).toBe("a6");
    expect(menuPrintFormat("a5").card).toEqual({ width: 148, height: 210 });
  });

  it("scales the A6 design and counts the cards per sheet", () => {
    expect(menuCardScale(menuPrintFormat("a4"))).toBe(2);
    expect(menuCardScale(menuPrintFormat("a6"))).toBe(1);
    expect(menuCardCount(menuPrintFormat("a6"))).toBe(1);
    expect(menuCardCount(menuPrintFormat("a4-4xa6"))).toBe(4);
    expect(menuCardCount(menuPrintFormat("a4-8xa7"))).toBe(8);
  });

  it("fits every sheet of cards on its page", () => {
    for (const f of MENU_PRINT_FORMATS) {
      expect(f.grid.cols * f.card.width).toBeLessThanOrEqual(f.page.width);
      expect(f.grid.rows * f.card.height).toBeLessThanOrEqual(f.page.height);
    }
  });

  it("writes the @page rule", () => {
    expect(menuPrintCss(menuPrintFormat("a7"))).toContain("@page { size: A7; margin: 0; }");
    expect(menuPrintCss(menuPrintFormat("a4-8xa7"))).toContain("size: A4 landscape;");
  });
});

describe("parseMenuTheme", () => {
  it("accepts only dark and light", () => {
    expect(parseMenuTheme("dark")).toBe("dark");
    expect(parseMenuTheme("light")).toBe("light");
    expect(parseMenuTheme("sepia")).toBeNull();
    expect(parseMenuTheme(null)).toBeNull();
  });
});

describe("formatMenuPrice", () => {
  it("uses a comma and the euro sign after the amount", () => {
    expect(formatMenuPrice(1150)).toBe("11,50 €");
    expect(formatMenuPrice(90)).toBe("0,90 €");
  });
});

describe("formatMenuUpdated", () => {
  const now = new Date("2026-12-21T15:00:00Z");

  it("says «hoje» for the same Lisbon day", () => {
    expect(formatMenuUpdated("2026-12-21T11:40:00Z", now)).toBe("Atualizada hoje, às 11h40");
  });

  it("says «ontem» for the day before", () => {
    expect(formatMenuUpdated("2026-12-20T09:05:00Z", now)).toBe("Atualizada ontem, às 9h05");
  });

  it("gives the day and month for older dates, and the year when it differs", () => {
    expect(formatMenuUpdated("2026-12-12T18:00:00Z", now)).toBe("Atualizada a 12 de dezembro, às 18h00");
    expect(formatMenuUpdated("2025-06-03T08:30:00Z", now)).toMatch(/^Atualizada a 3 de junho de 2025, às 9h30$/);
  });

  it("returns null without a valid date", () => {
    expect(formatMenuUpdated(null, now)).toBeNull();
    expect(formatMenuUpdated("", now)).toBeNull();
    expect(formatMenuUpdated("ontem", now)).toBeNull();
  });
});

describe("menuInitials", () => {
  it("skips short words", () => {
    expect(menuInitials("Prego em prato")).toBe("PP");
    expect(menuInitials("Bitoque da casa")).toBe("BC");
  });

  it("falls back to every word when all are short", () => {
    expect(menuInitials("Bolo")).toBe("B");
    expect(menuInitials("Chá")).toBe("C");
  });
});

describe("moveId", () => {
  it("swaps with the neighbour", () => {
    expect(moveId(["a", "b", "c"], "b", -1)).toEqual(["b", "a", "c"]);
    expect(moveId(["a", "b", "c"], "b", 1)).toEqual(["a", "c", "b"]);
  });

  it("keeps the list at the edges or for an unknown id", () => {
    expect(moveId(["a", "b"], "a", -1)).toEqual(["a", "b"]);
    expect(moveId(["a", "b"], "b", 1)).toEqual(["a", "b"]);
    expect(moveId(["a", "b"], "z", 1)).toEqual(["a", "b"]);
  });
});

describe("menu address", () => {
  it("builds the public address without double slashes", () => {
    expect(menuPublicUrl("https://vhteamfighters.pt/")).toBe("https://vhteamfighters.pt/associacao/ementa");
  });

  it("prints it without the scheme", () => {
    expect(menuDisplayUrl("https://vhteamfighters.pt/associacao/ementa/")).toBe(
      "vhteamfighters.pt/associacao/ementa",
    );
  });
});

describe("sortMenuItems", () => {
  const cat = (id: string, sortOrder: number): AdminMenuCategory => ({
    id,
    name: id,
    subtitle: null,
    slug: id,
    compact: false,
    sortOrder,
  });
  const item = (id: string, categoryId: string, sortOrder: number): AdminMenuItem => ({
    id,
    categoryId,
    name: id,
    description: null,
    priceCents: 100,
    imageUrl: null,
    available: true,
    featured: false,
    sortOrder,
  });

  it("orders by category first, then by dish order", () => {
    const sorted = sortMenuItems(
      [item("x", "b", 1), item("y", "a", 2), item("z", "a", 1), item("w", "zz", 1)],
      [cat("a", 1), cat("b", 2)],
    );
    expect(sorted).toHaveLength(4);
    expect(sorted.filter((i) => i.categoryId !== "zz").map((i) => i.id)).toEqual(["z", "y", "x"]);
  });
});
