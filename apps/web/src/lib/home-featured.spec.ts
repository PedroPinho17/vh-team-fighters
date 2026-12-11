import { describe, expect, it } from "vitest";
import {
  HOME_FEATURED_MAX,
  homeFeaturedLimitMessage,
  pickHomeFeatured,
  pickHomePeople,
} from "@vh/shared";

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

describe("pickHomePeople (homepage team carousel: no cap on the marked ones)", () => {
  it("shows every featured person, even more than three, in the given order", () => {
    const list = ["a", "b", "c", "d", "e", "f", "g"].map((id) => item(id, true));
    expect(ids(pickHomePeople(list))).toEqual(["a", "b", "c", "d", "e", "f", "g"]);
  });

  it("with some marked, shows only the marked ones", () => {
    const list = [item("a"), item("b", true), item("c"), item("d", true), item("e", true), item("f", true)];
    expect(ids(pickHomePeople(list))).toEqual(["b", "d", "e", "f"]);
  });

  it("with none marked, keeps the fallback: the first published (default 3, or the configured count)", () => {
    const list = ["a", "b", "c", "d", "e"].map((id) => item(id));
    expect(ids(pickHomePeople(list))).toEqual(["a", "b", "c"]);
    expect(ids(pickHomePeople(list, 5))).toEqual(["a", "b", "c", "d", "e"]);
    expect(ids(pickHomePeople([item("a", false), item("b", null as never)], 2))).toEqual(["a", "b"]);
  });

  it("an empty list stays empty", () => {
    expect(pickHomePeople([])).toEqual([]);
  });
});

describe("homeFeaturedLimitMessage (modalities only: a fixed grid, not a carousel)", () => {
  it("modality → clear pt-PT message with the limit", () => {
    expect(homeFeaturedLimitMessage("modality")).toBe(
      "Só é possível destacar 3 modalidades na página inicial. Retira o destaque a outra modalidade antes de destacar esta.",
    );
    expect(homeFeaturedLimitMessage("modality", 5)).toContain("destacar 5 modalidades");
  });
});
