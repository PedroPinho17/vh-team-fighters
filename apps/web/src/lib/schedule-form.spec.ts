import { describe, expect, it } from "vitest";
import {
  addMinutesHhmm,
  isEndAfterStart,
  setWeekDays,
  toggleWeekDay,
  WEEKDAY_SHORTCUTS,
} from "./schedule-form";

describe("schedule-form days", () => {
  it("toggles weekdays and keeps Monday-first order via setWeekDays", () => {
    expect(toggleWeekDay(["MONDAY"], "WEDNESDAY")).toEqual(["MONDAY", "WEDNESDAY"]);
    expect(setWeekDays(["FRIDAY", "MONDAY", "WEDNESDAY"])).toEqual([
      "MONDAY",
      "WEDNESDAY",
      "FRIDAY",
    ]);
    expect(WEEKDAY_SHORTCUTS.weekdays).toHaveLength(5);
    expect(WEEKDAY_SHORTCUTS.all).toHaveLength(7);
  });
});

describe("addMinutesHhmm", () => {
  it("adds 90 minutes for the Horários suggestion", () => {
    expect(addMinutesHhmm("19:00", 90)).toBe("20:30");
    expect(addMinutesHhmm("23:00", 90)).toBe("00:30");
    expect(addMinutesHhmm("bad", 90)).toBeNull();
  });
});

describe("isEndAfterStart", () => {
  it("requires end strictly after start", () => {
    expect(isEndAfterStart("19:00", "20:30")).toBe(true);
    expect(isEndAfterStart("19:00", "19:00")).toBe(false);
    expect(isEndAfterStart("", "20:00")).toBe(false);
  });
});
