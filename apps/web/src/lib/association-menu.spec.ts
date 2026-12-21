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
  type AdminMenuCategory,
  type AdminMenuItem,
} from "./association-menu";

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
