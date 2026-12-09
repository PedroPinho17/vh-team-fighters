import { WEEK_DAY_ORDER, type WeekDayCode } from "./schedule-week";
import { togglePersonModalityId } from "./people-form";

export { togglePersonModalityId as toggleScheduleModalityId };

export const WEEKDAY_SHORTCUTS = {
  weekdays: ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"] as WeekDayCode[],
  all: [...WEEK_DAY_ORDER] as WeekDayCode[],
};

export function toggleWeekDay(days: WeekDayCode[], day: WeekDayCode): WeekDayCode[] {
  return days.includes(day) ? days.filter((d) => d !== day) : [...days, day];
}

export function setWeekDays(days: WeekDayCode[]): WeekDayCode[] {
  return WEEK_DAY_ORDER.filter((d) => days.includes(d));
}

/** HH:mm + 90 minutes → HH:mm (wraps past midnight for display only). */
export function addMinutesHhmm(hhmm: string, minutes: number): string | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!m) return null;
  const total = Number(m[1]) * 60 + Number(m[2]) + minutes;
  const wrapped = ((total % (24 * 60)) + 24 * 60) % (24 * 60);
  const h = Math.floor(wrapped / 60);
  const min = wrapped % 60;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

export function isEndAfterStart(start: string, end: string): boolean {
  return Boolean(start && end && start < end);
}
