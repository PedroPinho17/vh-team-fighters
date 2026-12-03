import { describe, expect, it } from "vitest";
import { stripUndefined } from "./strip-undefined";

describe("stripUndefined", () => {
  it("removes undefined keys and keeps null / falsy values", () => {
    expect(
      stripUndefined({ a: undefined, b: null, c: 0, d: false, e: "", f: "x" }),
    ).toEqual({ b: null, c: 0, d: false, e: "", f: "x" });
    expect(Object.keys(stripUndefined({ a: undefined }))).toEqual([]);
  });
});
