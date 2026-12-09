import { describe, expect, it } from "vitest";
import { isoToDisplay, maskDateInput, parseDisplayDate } from "./date-field";

describe("isoToDisplay", () => {
  it("formats ISO to dd/mm/aaaa", () => {
    expect(isoToDisplay("2024-03-09")).toBe("09/03/2024");
    expect(isoToDisplay(null)).toBe("");
    expect(isoToDisplay("")).toBe("");
  });
});

describe("maskDateInput", () => {
  it("inserts slashes while typing", () => {
    expect(maskDateInput("0")).toBe("0");
    expect(maskDateInput("09")).toBe("09");
    expect(maskDateInput("090")).toBe("09/0");
    expect(maskDateInput("0903")).toBe("09/03");
    expect(maskDateInput("09032024")).toBe("09/03/2024");
    expect(maskDateInput("09/03/2024")).toBe("09/03/2024");
  });
});

describe("parseDisplayDate", () => {
  it("parses a valid date", () => {
    expect(parseDisplayDate("9/3/2024")).toEqual({ ok: true, iso: "2024-03-09" });
  });

  it("rejects invalid calendar dates", () => {
    expect(parseDisplayDate("31/02/2024")).toEqual({ ok: false, error: "Data inválida" });
    expect(parseDisplayDate("abc")).toEqual({ ok: false, error: "Data inválida" });
    expect(
      parseDisplayDate("abc", { messages: { invalid: "Invalid date", notFuture: "The date cannot be in the future" } }),
    ).toEqual({ ok: false, error: "Invalid date" });
  });

  it("treats empty as null", () => {
    expect(parseDisplayDate("")).toEqual({ ok: true, iso: null });
    expect(parseDisplayDate("   ")).toEqual({ ok: true, iso: null });
  });

  it("rejects future dates in birthDate mode", () => {
    const future = new Date();
    future.setFullYear(future.getFullYear() + 1);
    const text = `${String(future.getDate()).padStart(2, "0")}/${String(future.getMonth() + 1).padStart(2, "0")}/${future.getFullYear()}`;
    expect(parseDisplayDate(text, { birthDate: true })).toEqual({
      ok: false,
      error: "A data não pode ser futura",
    });
  });

  it("accepts a past birth date", () => {
    expect(parseDisplayDate("15/06/1990", { birthDate: true })).toEqual({
      ok: true,
      iso: "1990-06-15",
    });
  });
});
