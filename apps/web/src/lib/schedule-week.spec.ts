import { describe, expect, it } from "vitest";
import {
  groupSlotsByDay,
  isSlotToday,
  nextTrainingSlot,
  todayWeekDay,
  uniqueModalities,
  type ScheduleSlot,
} from "./schedule-week";

const slots: ScheduleSlot[] = [
  { id: "1", day: "MONDAY", startTime: "18:00", endTime: "19:30", modality: "Kickboxing" },
  { id: "2", day: "MONDAY", startTime: "19:30", endTime: "21:00", modality: "Boxe" },
  { id: "3", day: "WEDNESDAY", startTime: "10:00", endTime: "11:00", modality: "Kickboxing" },
];

describe("schedule-week helpers", () => {
  it("groups by day order and lists modalities", () => {
    const groups = groupSlotsByDay(slots);
    expect(groups.map((g) => g.day)).toEqual(["MONDAY", "WEDNESDAY"]);
    expect(groups[0].items.map((i) => i.startTime)).toEqual(["18:00", "19:30"]);
    expect(uniqueModalities(slots)).toEqual(["Boxe", "Kickboxing"]);
  });

  it("picks the next training today or tomorrow", () => {
    const mondayMorning = new Date("2026-03-02T09:00:00"); // Monday
    expect(todayWeekDay(mondayMorning)).toBe("MONDAY");
    expect(nextTrainingSlot(slots, mondayMorning)?.id).toBe("1");

    const mondayNight = new Date("2026-03-02T22:00:00");
    // Tomorrow is Tuesday — no slots → null (only today/tomorrow).
    expect(nextTrainingSlot(slots, mondayNight)).toBeNull();

    const tuesday = new Date("2026-03-03T09:00:00");
    expect(nextTrainingSlot(slots, tuesday)?.day).toBe("WEDNESDAY");

    expect(isSlotToday(slots[0], mondayMorning)).toBe(true);
    expect(isSlotToday(slots[2], mondayMorning)).toBe(false);
  });
});
