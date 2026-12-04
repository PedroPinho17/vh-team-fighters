export type ScheduleSlot = {
  id: string;
  day: string;
  startTime: string;
  endTime: string;
  modality: string;
  level?: string | null;
  note?: string | null;
};

export const WEEK_DAY_ORDER = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
] as const;

export type WeekDayCode = (typeof WEEK_DAY_ORDER)[number];

const JS_TO_WEEK: WeekDayCode[] = [
  "SUNDAY",
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
];

export function todayWeekDay(now = new Date()): WeekDayCode {
  return JS_TO_WEEK[now.getDay()];
}

export function groupSlotsByDay(slots: ScheduleSlot[]): Array<{ day: WeekDayCode; items: ScheduleSlot[] }> {
  const sorted = [...slots].sort(
    (a, b) =>
      WEEK_DAY_ORDER.indexOf(a.day as WeekDayCode) - WEEK_DAY_ORDER.indexOf(b.day as WeekDayCode) ||
      a.startTime.localeCompare(b.startTime),
  );
  return WEEK_DAY_ORDER.map((day) => ({
    day,
    items: sorted.filter((s) => s.day === day),
  })).filter((g) => g.items.length > 0);
}

export function uniqueModalities(slots: ScheduleSlot[]): string[] {
  return [...new Set(slots.map((s) => s.modality).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "pt"),
  );
}

/** Next upcoming slot today or tomorrow (local time), or null. */
export function nextTrainingSlot(slots: ScheduleSlot[], now = new Date()): ScheduleSlot | null {
  if (!slots.length) return null;
  const today = todayWeekDay(now);
  const tomorrow = WEEK_DAY_ORDER[(WEEK_DAY_ORDER.indexOf(today) + 1) % 7];
  const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  const todaySlots = slots
    .filter((s) => s.day === today && s.startTime >= hhmm)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
  if (todaySlots[0]) return todaySlots[0];

  const tomorrowSlots = slots
    .filter((s) => s.day === tomorrow)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
  return tomorrowSlots[0] ?? null;
}

export function isSlotToday(slot: ScheduleSlot, now = new Date()): boolean {
  return slot.day === todayWeekDay(now);
}
