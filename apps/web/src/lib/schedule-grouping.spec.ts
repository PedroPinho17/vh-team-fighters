import { describe, expect, it } from "vitest";
import {
  compactScheduleLines,
  formatCollapsedDays,
  formatGroupedScheduleLine,
  groupIdenticalScheduleSlots,
  normalizeScheduleLevel,
} from "./schedule-grouping";
import type { WeekDayCode } from "./schedule-week";

const monFri: WeekDayCode[] = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"];

describe("normalizeScheduleLevel", () => {
  it("treats empty and default all-levels copy as blank", () => {
    expect(normalizeScheduleLevel(null)).toBe("");
    expect(normalizeScheduleLevel("")).toBe("");
    expect(normalizeScheduleLevel("Todos os níveis")).toBe("");
    expect(normalizeScheduleLevel("All levels")).toBe("");
    expect(normalizeScheduleLevel("Todos los niveles")).toBe("");
    expect(normalizeScheduleLevel("Tous les niveaux")).toBe("");
  });

  it("keeps distinct levels", () => {
    expect(normalizeScheduleLevel("Avançados")).toBe("Avançados");
  });
});

describe("formatCollapsedDays", () => {
  it("collapses 3+ consecutive days into a localized range", () => {
    expect(formatCollapsedDays(monFri, "pt")).toBe("Seg a Sex");
    expect(formatCollapsedDays(monFri, "en")).toBe("Mon–Fri");
    expect(formatCollapsedDays(monFri, "es")).toBe("Lun a Vie");
    expect(formatCollapsedDays(monFri, "fr")).toBe("Lun à Ven");
  });

  it("joins 2 consecutive days with commas (not a range)", () => {
    expect(formatCollapsedDays(["MONDAY", "TUESDAY"], "pt")).toBe("Seg, Ter");
    expect(formatCollapsedDays(["SATURDAY"], "pt")).toBe("Sáb");
  });

  it("joins non-consecutive days with commas", () => {
    expect(formatCollapsedDays(["MONDAY", "WEDNESDAY", "FRIDAY"], "pt")).toBe(
      "Seg, Qua, Sex",
    );
    expect(formatCollapsedDays(["MONDAY", "TUESDAY", "WEDNESDAY", "FRIDAY"], "en")).toBe(
      "Mon–Wed, Fri",
    );
  });
});

describe("groupIdenticalScheduleSlots", () => {
  it("merges identical Mon–Fri slots into one row", () => {
    const slots = monFri.map((day, i) => ({
      day,
      startTime: "18:30",
      endTime: "20:00",
      level: "Todos os níveis",
      id: String(i),
    }));
    const rows = groupIdenticalScheduleSlots(slots);
    expect(rows).toHaveLength(1);
    expect(rows[0].days).toEqual(monFri);
    expect(rows[0].startTime).toBe("18:30");
    expect(rows[0].level).toBeNull();
  });

  it("keeps distinct times or levels as separate chronological rows", () => {
    const rows = groupIdenticalScheduleSlots([
      { day: "WEDNESDAY", startTime: "19:00", endTime: "20:00", level: "Iniciantes" },
      { day: "MONDAY", startTime: "18:00", endTime: "19:00", level: null },
      { day: "MONDAY", startTime: "19:00", endTime: "20:00", level: "Iniciantes" },
      { day: "FRIDAY", startTime: "18:00", endTime: "19:00", level: null },
    ]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      days: ["MONDAY", "FRIDAY"],
      startTime: "18:00",
      level: null,
    });
    expect(rows[1]).toMatchObject({
      days: ["MONDAY", "WEDNESDAY"],
      startTime: "19:00",
      level: "Iniciantes",
    });
  });
});

describe("formatGroupedScheduleLine / compactScheduleLines", () => {
  it("formats a compact Portuguese line", () => {
    const line = formatGroupedScheduleLine(
      { days: monFri, startTime: "18:30", endTime: "20:00", level: null },
      "pt",
    );
    expect(line).toBe("Seg a Sex · 18:30–20:00 · Todos os níveis");
  });

  it("builds compact lines for modality cards", () => {
    const lines = compactScheduleLines(
      [
        { day: "SATURDAY", startTime: "10:00", endTime: "11:30", level: "Kids" },
        { day: "MONDAY", startTime: "18:30", endTime: "20:00", level: null },
        { day: "TUESDAY", startTime: "18:30", endTime: "20:00", level: null },
        { day: "WEDNESDAY", startTime: "18:30", endTime: "20:00", level: null },
      ],
      "en",
    );
    expect(lines).toEqual([
      "Mon–Wed · 18:30–20:00 · All levels",
      "Sat · 10:00–11:30 · Kids",
    ]);
  });
});
