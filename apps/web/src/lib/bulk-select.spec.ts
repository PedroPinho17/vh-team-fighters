import { describe, expect, it } from "vitest";
import { allOptionIds, allOptionsSelected, selectAllKeepingUnlisted } from "./bulk-select";

const OPTIONS = [{ id: "a" }, { id: "b" }, { id: "c" }];

describe("bulk-select", () => {
  it("allOptionIds lists every option in the order shown", () => {
    expect(allOptionIds(OPTIONS)).toEqual(["a", "b", "c"]);
    expect(allOptionIds([])).toEqual([]);
  });

  it("allOptionsSelected is false for an empty list and needs every option", () => {
    expect(allOptionsSelected([], [])).toBe(false);
    expect(allOptionsSelected(OPTIONS, ["a", "b"])).toBe(false);
    expect(allOptionsSelected(OPTIONS, ["c", "a", "b"])).toBe(true);
    expect(allOptionsSelected(OPTIONS, ["a", "b", "c", "x"])).toBe(true);
  });

  it("selectAllKeepingUnlisted adds the listed options once and keeps ids that are not listed", () => {
    expect(selectAllKeepingUnlisted(OPTIONS, [])).toEqual(["a", "b", "c"]);
    expect(selectAllKeepingUnlisted(OPTIONS, ["b"])).toEqual(["a", "b", "c"]);
    expect(selectAllKeepingUnlisted(OPTIONS, ["x", "b"])).toEqual(["x", "a", "b", "c"]);
  });
});