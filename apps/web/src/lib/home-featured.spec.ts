import { describe, expect, it } from "vitest";
import { HOME_FEATURED_MAX, homeFeaturedLimitMessage, pickHomeFeatured } from "@vh/shared";

const item = (id: string, featuredOnHome?: boolean) => ({ id, featuredOnHome });
const ids = (list: Array<{ id: string }>) => list.map((i) => i.id);

describe("pickHomeFeatured", () => {
  it("allows three featured items", () => {
    expect(HOME_FEATURED_MAX).toBe(3);
  });

  it("shows only the featured items, keeping the given order", () => {
    const list = [item("a"), item("b", true), item("c"), item("d", true)];
    expect(ids(pickHomeFeatured(list))).toEqual(["b", "d"]);
  });

  it("never shows more than three, even if more are flagged", () => {
    const list = ["a", "b", "c", "d", "e"].map((id) => item(id, true));
    expect(ids(pickHomeFeatured(list))).toEqual(["a", "b", "c"]);
  });

  it("falls back to the first three when none is featured", () => {
    const list = [item("a"), item("b", false), item("c"), item("d")];
    expect(ids(pickHomeFeatured(list))).toEqual(["a", "b", "c"]);
  });

  it("a single featured item is shown alone (no padding from the rest)", () => {
    const list = [item("a"), item("b", true), item("c")];
    expect(ids(pickHomeFeatured(list))).toEqual(["b"]);
  });

  it("an empty list stays empty", () => {
    expect(pickHomeFeatured([])).toEqual([]);
  });

  it("treats missing / null flags as not featured (older API payloads)", () => {
    const list = [{ id: "a" }, { id: "b", featuredOnHome: null }];
    expect(ids(pickHomeFeatured(list))).toEqual(["a", "b"]);
  });
});

describe("homeFeaturedLimitMessage", () => {
  it.each([
    [
      "modality",
      "Só é possível destacar 3 modalidades na página inicial. Retira o destaque a outra modalidade antes de destacar esta.",
    ],
    [
      "COACH",
      "Só é possível destacar 3 treinadores na página inicial. Retira o destaque a outro treinador antes de destacar este.",
    ],
    [
      "FIGHTER",
      "Só é possível destacar 3 lutadores na página inicial. Retira o destaque a outro lutador antes de destacar este.",
    ],
  ] as const)("%s → clear pt-PT message", (kind, message) => {
    expect(homeFeaturedLimitMessage(kind)).toBe(message);
  });
});
