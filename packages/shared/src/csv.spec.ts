import { describe, expect, it } from "vitest";
import { CSV_FORMULA_PREFIX, csvSafeCell } from "./csv";

describe("csvSafeCell", () => {
  it("neutralizes formula prefixes", () => {
    for (const input of ["=1+1", "+351", "-2", "@SUM(A1)", "\tTAB", "\rCR"]) {
      expect(csvSafeCell(input)).toBe(`"'${input.replace(/"/g, '""')}"`);
    }
  });

  it("also guards formulas behind leading whitespace / no-break spaces / BOM", () => {
    expect(csvSafeCell(" =cmd|' /C calc'!A0")).toBe(`"' =cmd|' /C calc'!A0"`);
    expect(csvSafeCell("   +1")).toBe(`"'   +1"`);
    expect(csvSafeCell(" =1")).toBe(`"' =1"`);
    expect(csvSafeCell("\n=1")).toBe(`"'\n=1"`);
    expect(csvSafeCell("﻿@x")).toBe(`"'﻿@x"`);
  });

  it("quotes separators, quotes and line breaks; leaves plain values alone", () => {
    expect(csvSafeCell("a;b")).toBe('"a;b"');
    expect(csvSafeCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvSafeCell("linha 1\nlinha 2")).toBe('"linha 1\nlinha 2"');
    expect(csvSafeCell("Ana Silva")).toBe("Ana Silva");
    expect(csvSafeCell("a=b")).toBe("a=b");
    expect(csvSafeCell("12,50")).toBe("12,50");
  });

  it("handles null, numbers and booleans", () => {
    expect(csvSafeCell(null)).toBe("");
    expect(csvSafeCell(undefined)).toBe("");
    expect(csvSafeCell(12)).toBe("12");
    expect(csvSafeCell(-5)).toBe(`"'-5"`);
    expect(csvSafeCell(true)).toBe("true");
  });

  it("quoteAll wraps every cell", () => {
    expect(csvSafeCell("Ana", { quoteAll: true })).toBe('"Ana"');
    expect(csvSafeCell("", { quoteAll: true })).toBe('""');
    expect(csvSafeCell(" =1", { quoteAll: true })).toBe(`"' =1"`);
  });

  it("exposes the prefix pattern", () => {
    expect(CSV_FORMULA_PREFIX.test("  @x")).toBe(true);
    expect(CSV_FORMULA_PREFIX.test("x@")).toBe(false);
  });
});
