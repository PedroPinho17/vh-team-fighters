export type ScheduleModality = { id: string; name: string; slug: string };

export type ScheduleSlot = {
  id: string;
  day: string;
  startTime: string;
  endTime: string;
  /** Combined label (free text or catalogue names joined). */
  modality: string;
  modalityIds?: string[];
  modalities?: ScheduleModality[];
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

/** The club trains in Lobão: schedules are always read in Portuguese mainland time. */
export const SCHEDULE_TIMEZONE = "Europe/Lisbon";

const WEEKDAY_BY_NAME: Record<string, WeekDayCode> = {
  monday: "MONDAY",
  tuesday: "TUESDAY",
  wednesday: "WEDNESDAY",
  thursday: "THURSDAY",
  friday: "FRIDAY",
  saturday: "SATURDAY",
  sunday: "SUNDAY",
};

let lisbonFormatter: Intl.DateTimeFormat | null = null;

function formatter(): Intl.DateTimeFormat {
  lisbonFormatter ??= new Intl.DateTimeFormat("en-US", {
    timeZone: SCHEDULE_TIMEZONE,
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  return lisbonFormatter;
}

export type LisbonTimeParts = { weekday: WeekDayCode; hour: number; minute: number };

/** Weekday, hour and minute of `now` on the wall clock in Europe/Lisbon (WET / WEST). */
export function lisbonTimeParts(now: Date = new Date()): LisbonTimeParts {
  const parts = formatter().formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
  const weekday = WEEKDAY_BY_NAME[get("weekday").toLowerCase()];
  if (!weekday) throw new Error(`Unexpected weekday from Intl: ${get("weekday")}`);
  return {
    weekday,
    // Some engines report midnight as "24" even with h23.
    hour: Number(get("hour")) % 24,
    minute: Number(get("minute")),
  };
}

/** Weekday in Europe/Lisbon — never the server's or browser's own timezone. */
export function todayWeekDay(now: Date = new Date()): WeekDayCode {
  return lisbonTimeParts(now).weekday;
}

/** Calendar date `YYYY-MM-DD` on the wall clock in Europe/Lisbon. */
export function lisbonTodayYmd(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SCHEDULE_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}`;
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

/** Display label for a slot: prefer catalogue names when present. */
export function slotModalityNames(slot: ScheduleSlot): string[] {
  if (slot.modalities?.length) return slot.modalities.map((m) => m.name);
  return slot.modality ? [slot.modality] : [];
}

/** Combined modality label for the active language (Intl.ListFormat). */
export function formatSlotModalities(
  slot: ScheduleSlot,
  formatList: (items: readonly string[]) => string,
): string {
  const names = slotModalityNames(slot);
  if (!names.length) return "";
  return formatList(names) || names.join(", ");
}

export function uniqueModalities(slots: ScheduleSlot[]): string[] {
  const names = slots.flatMap((s) => slotModalityNames(s));
  return [...new Set(names.filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt"));
}

/** Slots that include a catalogue modality by id or slug. */
export function slotsForModality(
  slots: ScheduleSlot[],
  modality: { id: string; slug?: string | null },
): ScheduleSlot[] {
  return slots.filter((s) => {
    if (s.modalities?.some((m) => m.id === modality.id || (modality.slug && m.slug === modality.slug))) {
      return true;
    }
    if (!s.modalities?.length && modality.slug && s.modality) {
      // Free-text fallback: no match by slug.
      return false;
    }
    return false;
  });
}

function byStartTime(a: ScheduleSlot, b: ScheduleSlot): number {
  return a.startTime.localeCompare(b.startTime);
}

/**
 * Next upcoming slot from `now` (Europe/Lisbon), looking at the whole week and wrapping
 * around: later today, then the following days, then — last — earlier today next week.
 * Null only when there are no slots on a valid weekday.
 */
export function nextTrainingSlot(slots: ScheduleSlot[], now: Date = new Date()): ScheduleSlot | null {
  if (!slots.length) return null;
  const { weekday, hour, minute } = lisbonTimeParts(now);
  const hhmm = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  const todayIndex = WEEK_DAY_ORDER.indexOf(weekday);

  for (let offset = 0; offset <= 7; offset++) {
    const day = WEEK_DAY_ORDER[(todayIndex + offset) % 7];
    const candidates = slots
      .filter((s) => {
        if (s.day !== day) return false;
        if (offset === 0) return s.startTime >= hhmm; // still to come today
        if (offset === 7) return s.startTime < hhmm; // today's earlier slots, a week later
        return true;
      })
      .sort(byStartTime);
    if (candidates[0]) return candidates[0];
  }
  return null;
}

export type RelativeDay = "today" | "tomorrow" | "weekday";

/** How to name `slotDay` to a visitor on `todayDay`: today, tomorrow or by weekday. */
export function relativeDayLabel(slotDay: string, todayDay: WeekDayCode): RelativeDay {
  if (slotDay === todayDay) return "today";
  const tomorrow = WEEK_DAY_ORDER[(WEEK_DAY_ORDER.indexOf(todayDay) + 1) % 7];
  return slotDay === tomorrow ? "tomorrow" : "weekday";
}

/** `todayDay` comes from the caller (a server prop) so server and client render the same. */
export function isSlotToday(slot: ScheduleSlot, todayDay: WeekDayCode): boolean {
  return slot.day === todayDay;
}
