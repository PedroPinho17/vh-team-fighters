import { describe, expect, it } from "vitest";
import { maskTimeInput, parseTimeValue } from "./time-field";

describe("maskTimeInput", () => {
  it("inserts a colon after two digits", () => {
    expect(maskTimeInput("0")).toBe("0");
    expect(maskTimeInput("09")).toBe("09");
    expect(maskTimeInput("093")).toBe("09:3");
    expect(maskTimeInput("0930")).toBe("09:30");
    expect(maskTimeInput("09:30")).toBe("09:30");
  });
});

describe("parseTimeValue", () => {
  it("accepts 24h HH:mm", () => {
    expect(parseTimeValue("09:30")).toEqual({ ok: true, value: "09:30" });
    expect(parseTimeValue("23:59")).toEqual({ ok: true, value: "23:59" });
    expect(parseTimeValue("00:00")).toEqual({ ok: true, value: "00:00" });
  });

  it("rejects invalid times", () => {
    expect(parseTimeValue("24:00")).toEqual({ ok: false, error: "Hora inválida" });
    expect(parseTimeValue("9:30")).toEqual({ ok: false, error: "Hora inválida" });
    expect(parseTimeValue("abc")).toEqual({ ok: false, error: "Hora inválida" });
  });

  it("allows empty when optional", () => {
    expect(parseTimeValue("", true)).toEqual({ ok: true, value: "" });
    expect(parseTimeValue("", false)).toEqual({ ok: false, error: "Hora inválida" });
  });
});
