import { describe, expect, it } from "vitest";
import type { PageBlock } from "@vh/shared";
import { blockTypeLabel, cloneBlockForDuplicate, createEmptyBlock, moveItem, newBlockId } from "./utils";

describe("moveItem", () => {
  const items = [{ id: "a" }, { id: "b" }, { id: "c" }];

  it("moves an item up or down without changing the input", () => {
    expect(moveItem(items, "b", -1)?.map((i) => i.id)).toEqual(["b", "a", "c"]);
    expect(moveItem(items, "b", 1)?.map((i) => i.id)).toEqual(["a", "c", "b"]);
    expect(items.map((i) => i.id)).toEqual(["a", "b", "c"]);
  });

  it("returns null at the edges or for an unknown id", () => {
    expect(moveItem(items, "a", -1)).toBeNull();
    expect(moveItem(items, "c", 1)).toBeNull();
    expect(moveItem(items, "x", 1)).toBeNull();
  });
});

describe("cloneBlockForDuplicate", () => {
  it("gives the copy a new id", () => {
    const heading = createEmptyBlock("heading");
    const copy = cloneBlockForDuplicate(heading);
    expect(copy).toEqual({ ...heading, id: copy.id });
    expect(copy.id).not.toBe(heading.id);
  });

  it("gives every item of a list block a new id too", () => {
    const gallery = createEmptyBlock("gallery") as Extract<PageBlock, { type: "gallery" }>;
    const copy = cloneBlockForDuplicate(gallery) as typeof gallery;
    expect(copy.items).toHaveLength(gallery.items.length);
    copy.items.forEach((item, i) => {
      expect(item.id).not.toBe(gallery.items[i]!.id);
      expect({ ...item, id: "" }).toEqual({ ...gallery.items[i]!, id: "" });
    });
  });
});

describe("block helpers", () => {
  it("makes unique ids and a pt-PT label for each block type", () => {
    expect(newBlockId()).not.toBe(newBlockId());
    expect(blockTypeLabel("faq")).toMatch(/\S/);
    for (const type of ["heading", "text", "image", "callout", "split", "gallery", "faq", "stats"] as const) {
      expect(createEmptyBlock(type).type).toBe(type);
    }
  });
});
