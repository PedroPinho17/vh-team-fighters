import { describe, expect, it } from "vitest";
import type { ScheduleExceptionRow, Slot } from "./types";
import {
  emptyExceptionForm,
  emptySlotForm,
  formatExceptionDates,
  groupSlotsByDay,
  modalityIdsOf,
  scheduleOverlapWarnings,
  splitExceptions,
} from "./utils";

const slot = (over: Partial<Slot>): Slot => ({
  id: "s1",
  day: "MONDAY",
  startTime: "19:00",
  endTime: "20:00",
  modality: "Boxe",
  ...over,
});

const exception = (over: Partial<ScheduleExceptionRow>): ScheduleExceptionRow => ({
  id: "e1",
  startDate: "2026-12-24",
  endDate: "2026-12-24",
  kind: "CLOSED",
  title: "Natal",
  ...over,
});

describe("empty forms", () => {
  it("start a slot on Monday 19:00–20:30 with the next order", () => {
    expect(emptySlotForm(4)).toMatchObject({ day: "MONDAY", startTime: "19:00", endTime: "20:30", sortOrder: "4" });
  });

  it("start an exception on the given day", () => {
    expect(emptyExceptionForm("2026-12-15")).toMatchObject({ startDate: "2026-12-15", endDate: "2026-12-15", kind: "CLOSED" });
  });
});

describe("modalityIdsOf", () => {
  it("reads ids, then the modalities, then the single legacy id", () => {
    expect(modalityIdsOf(slot({ modalityIds: ["a", "b"] }))).toEqual(["a", "b"]);
    expect(modalityIdsOf(slot({ modalities: [{ id: "c", name: "C", slug: "c" }] }))).toEqual(["c"]);
    expect(modalityIdsOf(slot({ modalityId: "d" }))).toEqual(["d"]);
    expect(modalityIdsOf(slot({}))).toEqual([]);
  });
});

describe("formatExceptionDates", () => {
  it("shows one date for a single day and a range otherwise", () => {
    const single = formatExceptionDates(exception({}));
    const range = formatExceptionDates(exception({ endDate: "2026-12-26" }));
    expect(single).not.toContain("–");
    expect(range.startsWith(single)).toBe(true);
    expect(range).toContain(" – ");
  });
});

describe("scheduleOverlapWarnings", () => {
  const form = {
    startTime: "19:30",
    endTime: "20:30",
    day: "MONDAY" as const,
    days: ["MONDAY" as const, "TUESDAY" as const],
    modality: "",
    modalityIds: ["box"],
  };

  it("warns about a slot of the same modality that overlaps", () => {
    const warnings = scheduleOverlapWarnings(form, [slot({ modalityIds: ["box"] })], null);
    expect(warnings).toEqual(["Segunda: sobreposição com 19:00–20:00 (Boxe)."]);
  });

  it("ignores other modalities, other days, touching times and the slot being edited", () => {
    expect(scheduleOverlapWarnings(form, [slot({ modalityIds: ["mma"] })], null)).toBeNull();
    expect(scheduleOverlapWarnings(form, [slot({ day: "FRIDAY", modalityIds: ["box"] })], null)).toBeNull();
    expect(
      scheduleOverlapWarnings({ ...form, startTime: "20:00" }, [slot({ modalityIds: ["box"] })], null),
    ).toBeNull();
    expect(scheduleOverlapWarnings({ ...form, day: "MONDAY" }, [slot({ modalityIds: ["box"] })], "s1")).toBeNull();
  });

  it("compares free-text modalities when neither slot has ids", () => {
    const free = { ...form, modalityIds: [], modality: " boxe " };
    expect(scheduleOverlapWarnings(free, [slot({})], null)).toHaveLength(1);
    expect(scheduleOverlapWarnings({ ...free, modality: "MMA" }, [slot({})], null)).toBeNull();
    expect(scheduleOverlapWarnings(free, [slot({ modalityIds: ["box"] })], null)).toBeNull();
  });

  it("checks nothing until both times are valid", () => {
    expect(scheduleOverlapWarnings({ ...form, endTime: "" }, [slot({ modalityIds: ["box"] })], null)).toBeNull();
    expect(scheduleOverlapWarnings({ ...form, endTime: "18:00" }, [slot({ modalityIds: ["box"] })], null)).toBeNull();
  });
});

describe("splitExceptions", () => {
  it("keeps upcoming ones soonest first and past ones latest first", () => {
    const rows = [
      exception({ id: "a", startDate: "2026-12-31", endDate: "2026-12-31" }),
      exception({ id: "b", startDate: "2026-12-10", endDate: "2026-12-20" }),
      exception({ id: "c", startDate: "2026-11-01", endDate: "2026-11-01" }),
      exception({ id: "d", startDate: "2026-12-01", endDate: "2026-12-02" }),
    ];
    const { upcomingExceptions, pastExceptions } = splitExceptions(rows, "2026-12-15");
    expect(upcomingExceptions.map((r) => r.id)).toEqual(["b", "a"]);
    expect(pastExceptions.map((r) => r.id)).toEqual(["d", "c"]);
  });
});

describe("groupSlotsByDay", () => {
  it("lists only days with slots, in week order, sorted by order then time", () => {
    const groups = groupSlotsByDay([
      slot({ id: "w", day: "WEDNESDAY" }),
      slot({ id: "m2", startTime: "18:00", sortOrder: 2 }),
      slot({ id: "m1", startTime: "20:00", sortOrder: 1 }),
      slot({ id: "m3", startTime: "07:00", sortOrder: 2 }),
    ]);
    expect(groups.map((g) => [g.day, g.items.map((s) => s.id)])).toEqual([
      ["MONDAY", ["m1", "m3", "m2"]],
      ["WEDNESDAY", ["w"]],
    ]);
  });
});
