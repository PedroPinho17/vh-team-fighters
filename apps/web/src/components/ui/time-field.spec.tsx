import { describe, expect, it } from "vitest";
import {
  autocompleteTimeInput,
  maskTimeInput,
  parseTimeValue,
  timeStepOptions,
} from "./time-field";

describe("maskTimeInput", () => {
  it("inserts a colon after two digits", () => {
    expect(maskTimeInput("0")).toBe("0");
    expect(maskTimeInput("09")).toBe("09");
    expect(maskTimeInput("093")).toBe("09:3");
    expect(maskTimeInput("0930")).toBe("09:30");
    expect(maskTimeInput("09:30")).toBe("09:30");
  });
});

describe("autocompleteTimeInput", () => {
  it("completes partial and colloquial inputs", () => {
    expect(autocompleteTimeInput("11")).toBe("11:00");
    expect(autocompleteTimeInput("930")).toBe("09:30");
    expect(autocompleteTimeInput("9h")).toBe("09:00");
    expect(autocompleteTimeInput("18h30")).toBe("18:30");
    expect(autocompleteTimeInput("18:30")).toBe("18:30");
  });
});

describe("parseTimeValue", () => {
  it("accepts 24h HH:mm", () => {
    expect(parseTimeValue("09:30")).toEqual({ ok: true, value: "09:30" });
    expect(parseTimeValue("23:59")).toEqual({ ok: true, value: "23:59" });
  });

  it("autocompletes before validating", () => {
    expect(parseTimeValue("9h")).toEqual({ ok: true, value: "09:00" });
  });

  it("rejects garbage with invalid message", () => {
    expect(parseTimeValue("abc")).toEqual({ ok: false, error: "Hora inválida" });
    expect(parseTimeValue("24:00")).toEqual({ ok: false, error: "Hora inválida" });
  });

  it("empty optional is ok; empty required uses Indique a hora", () => {
    expect(parseTimeValue("", true)).toEqual({ ok: true, value: "" });
    expect(parseTimeValue("", false)).toEqual({ ok: false, error: "Indique a hora" });
  });
});

describe("timeStepOptions", () => {
  it("returns 15-minute steps", () => {
    const steps = timeStepOptions(15);
    expect(steps[0]).toBe("00:00");
    expect(steps).toContain("19:00");
    expect(steps).toContain("19:15");
    expect(steps.at(-1)).toBe("23:45");
    expect(steps).toHaveLength(96);
  });
});
