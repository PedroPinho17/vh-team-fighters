import { describe, expect, it } from "vitest";
import { nextListOrder } from "./next-list-order";

describe("nextListOrder", () => {
  it("returns 1 for an empty list", () => {
    expect(nextListOrder([])).toBe(1);
  });

  it("returns max + 1", () => {
    expect(nextListOrder([0, 2, 1])).toBe(3);
    expect(nextListOrder([5])).toBe(6);
  });

  it("ignores nullish values", () => {
    expect(nextListOrder([null, undefined, 2])).toBe(3);
  });
});
