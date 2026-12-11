import { SITE_LIMIT_DEFAULTS } from "@vh/shared";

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

export type NextUpcomingTraining = {
  day: WeekDayCode;
  ymd: string;
  startTime: string;
  endTime: string;
  modalities: string[];
  relative: RelativeDay;
  /** True when the session comes from a SPECIAL_HOURS exception. */
  fromException: boolean;
};

function startStillUpcoming(startTime: string, offset: number, hhmm: string): boolean {
  if (offset === 0) return startTime >= hhmm;
  if (offset === 7) return startTime < hhmm;
  return true;
}

/**
 * Next upcoming session in Europe/Lisbon, honouring ScheduleException:
 * CLOSED days are skipped; SPECIAL_HOURS replace that day's regular slots.
 */
export function nextUpcomingTraining(
  slots: ScheduleSlot[],
  exceptions: ScheduleException[],
  now: Date = new Date(),
): NextUpcomingTraining | null {
  if (!slots.length && !exceptions.some((e) => e.kind === "SPECIAL_HOURS")) return null;

  const { weekday, hour, minute } = lisbonTimeParts(now);
  const hhmm = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  const todayIndex = WEEK_DAY_ORDER.indexOf(weekday);
  const todayYmd = lisbonTodayYmd(now);

  for (let offset = 0; offset <= 7; offset++) {
    const day = WEEK_DAY_ORDER[(todayIndex + offset) % 7];
    const ymd = addDaysYmd(todayYmd, offset);
    const exception = exceptionForDate(exceptions, ymd);

    if (exception?.kind === "CLOSED") continue;

    // offset 7 is the same weekday next week — never label it "today".
    const relative: RelativeDay =
      offset === 0 ? "today" : offset === 1 ? "tomorrow" : "weekday";

    if (
      exception?.kind === "SPECIAL_HOURS" &&
      exception.specialStartTime &&
      exception.specialEndTime
    ) {
      if (!startStillUpcoming(exception.specialStartTime, offset, hhmm)) continue;
      const daySlots = slots.filter((s) => s.day === day);
      const modalities = [...new Set(daySlots.flatMap((s) => slotModalityNames(s)))];
      return {
        day,
        ymd,
        startTime: exception.specialStartTime,
        endTime: exception.specialEndTime,
        modalities,
        relative,
        fromException: true,
      };
    }

    if (exception?.kind === "SPECIAL_HOURS") continue;

    const candidates = slots
      .filter((s) => s.day === day && startStillUpcoming(s.startTime, offset, hhmm))
      .sort(byStartTime);
    const slot = candidates[0];
    if (!slot) continue;

    return {
      day,
      ymd,
      startTime: slot.startTime,
      endTime: slot.endTime,
      modalities: slotModalityNames(slot),
      relative,
      fromException: false,
    };
  }

  return null;
}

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

export type ScheduleExceptionKind = "CLOSED" | "SPECIAL_HOURS";

export type ScheduleException = {
  id: string;
  startDate: string;
  endDate: string;
  kind: ScheduleExceptionKind;
  title: string;
  note?: string | null;
  specialStartTime?: string | null;
  specialEndTime?: string | null;
  published?: boolean;
};

export type WeekDayColumn = {
  day: WeekDayCode;
  ymd: string;
};

/** Add calendar days to an ISO `YYYY-MM-DD` (UTC noon trick avoids DST edge cases). */
export function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
  return dt.toISOString().slice(0, 10);
}

/** Monday–Sunday of the week containing `ymd` (Monday-first, Europe/Lisbon calendar). */
export function weekColumnsForYmd(ymd: string, todayWeekday: WeekDayCode): WeekDayColumn[] {
  const todayIndex = WEEK_DAY_ORDER.indexOf(todayWeekday);
  const mondayYmd = addDaysYmd(ymd, -todayIndex);
  return WEEK_DAY_ORDER.map((day, i) => ({
    day,
    ymd: addDaysYmd(mondayYmd, i),
  }));
}

export function exceptionCoversDate(
  exception: ScheduleException,
  ymd: string,
): boolean {
  return exception.startDate <= ymd && exception.endDate >= ymd;
}

/** Prefer CLOSED over SPECIAL_HOURS when both somehow overlap. */
export function exceptionForDate(
  exceptions: ScheduleException[],
  ymd: string,
): ScheduleException | null {
  const hits = exceptions.filter((e) => exceptionCoversDate(e, ymd));
  if (!hits.length) return null;
  return hits.find((e) => e.kind === "CLOSED") ?? hits[0];
}

/**
 * Mon–Sat always; Sunday only when there is a Sunday class or a Sunday exception
 * in the current week.
 */
export function visibleWeekDays(
  columns: WeekDayColumn[],
  slots: ScheduleSlot[],
  exceptions: ScheduleException[],
): WeekDayColumn[] {
  const hasSundaySlot = slots.some((s) => s.day === "SUNDAY");
  const sundayCol = columns.find((c) => c.day === "SUNDAY");
  const hasSundayException = sundayCol
    ? Boolean(exceptionForDate(exceptions, sundayCol.ymd))
    : false;
  return columns.filter(
    (c) => c.day !== "SUNDAY" || hasSundaySlot || hasSundayException,
  );
}

/** Replace slot modality names with localized catalogue names (fallback: keep API name). */
export function withLocalizedSlotModalities(
  slots: ScheduleSlot[],
  catalog: Array<{ id: string; name: string; slug: string }>,
): ScheduleSlot[] {
  const byId = new Map(catalog.map((m) => [m.id, m]));
  const bySlug = new Map(catalog.filter((m) => m.slug).map((m) => [m.slug, m]));
  return slots.map((slot) => {
    if (!slot.modalities?.length) return slot;
    const modalities = slot.modalities.map((m) => {
      const hit = byId.get(m.id) ?? (m.slug ? bySlug.get(m.slug) : undefined);
      if (!hit) return m;
      return { id: m.id, name: hit.name, slug: hit.slug || m.slug };
    });
    return {
      ...slot,
      modalities,
      modality: modalities.map((m) => m.name).join(", "),
    };
  });
}

/** Unique catalogue modalities present on slots (for filter chips). */
export function uniqueSlotModalityFilters(
  slots: ScheduleSlot[],
): Array<{ id: string; name: string; slug: string }> {
  const map = new Map<string, { id: string; name: string; slug: string }>();
  for (const slot of slots) {
    for (const m of slot.modalities ?? []) {
      if (!map.has(m.id)) map.set(m.id, { id: m.id, name: m.name, slug: m.slug });
    }
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, "pt"));
}

export function filterSlotsByModalityId(
  slots: ScheduleSlot[],
  modalityId: string | null,
): ScheduleSlot[] {
  if (!modalityId) return slots;
  return slots.filter((s) => s.modalities?.some((m) => m.id === modalityId));
}

const DEFAULT_LEVEL_RE =
  /^(todos os n[ií]veis|all levels|todos los niveles|tous les niveaux)$/i;

/**
 * Hide per-slot level badges when every visible slot shares the same level
 * (including empty / default “All levels” wording).
 */
export function shouldShowLevelBadges(slots: ScheduleSlot[]): boolean {
  if (slots.length <= 1) return false;
  const norms = slots.map((s) => {
    const raw = (s.level ?? "").trim();
    if (!raw || DEFAULT_LEVEL_RE.test(raw)) return "";
    return raw.toLowerCase();
  });
  const first = norms[0];
  return norms.some((n) => n !== first);
}

/**
 * First published exception starting after `weekEndYmd` within `withinDays`
 * (SiteSettings.scheduleNoticeDaysAhead, default 14).
 */
export function upcomingExceptionNotice(
  exceptions: ScheduleException[],
  weekEndYmd: string,
  withinDays: number = SITE_LIMIT_DEFAULTS.scheduleNoticeDaysAhead,
): ScheduleException | null {
  const limit = addDaysYmd(weekEndYmd, withinDays);
  const upcoming = exceptions
    .filter((e) => e.startDate > weekEndYmd && e.startDate <= limit)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  return upcoming[0] ?? null;
}

/**
 * Public fetch window: Monday of current week → today+30 days, or further when the
 * upcoming-change notice looks past that (week end + `noticeDaysAhead`).
 */
export function scheduleExceptionQueryRange(
  now: Date = new Date(),
  noticeDaysAhead: number = SITE_LIMIT_DEFAULTS.scheduleNoticeDaysAhead,
): {
  from: string;
  to: string;
  todayYmd: string;
  todayWeekday: WeekDayCode;
  week: WeekDayColumn[];
} {
  const todayYmd = lisbonTodayYmd(now);
  const todayWeekday = todayWeekDay(now);
  const week = weekColumnsForYmd(todayYmd, todayWeekday);
  const defaultTo = addDaysYmd(todayYmd, 30);
  const noticeTo = addDaysYmd(week[week.length - 1].ymd, noticeDaysAhead);
  return {
    from: week[0].ymd,
    to: noticeTo > defaultTo ? noticeTo : defaultTo,
    todayYmd,
    todayWeekday,
    week,
  };
}

/** Ordered unique weekdays that have at least one slot. */
export function trainingDaysFromSlots(slots: ScheduleSlot[]): WeekDayCode[] {
  const present = new Set(
    slots
      .map((s) => s.day)
      .filter((d): d is WeekDayCode => (WEEK_DAY_ORDER as readonly string[]).includes(d)),
  );
  return WEEK_DAY_ORDER.filter((d) => present.has(d));
}

/**
 * Compact training-day range for hero stats (e.g. «Seg–Sáb»).
 * Uses the first and last weekday that has slots (span), even with mid-week gaps.
 */
export function formatTrainingDayRange(
  days: WeekDayCode[],
  shortLabel: (day: WeekDayCode) => string,
): string {
  if (!days.length) return "";
  if (days.length === 1) return shortLabel(days[0]);
  return `${shortLabel(days[0])}–${shortLabel(days[days.length - 1])}`;
}

/** Unique sorted time bands `startTime|endTime` across slots (for hours×days tables). */
export function uniqueTimeBands(slots: ScheduleSlot[]): Array<{ startTime: string; endTime: string }> {
  const map = new Map<string, { startTime: string; endTime: string }>();
  for (const slot of slots) {
    const key = `${slot.startTime}|${slot.endTime}`;
    if (!map.has(key)) map.set(key, { startTime: slot.startTime, endTime: slot.endTime });
  }
  return [...map.values()].sort(
    (a, b) => a.startTime.localeCompare(b.startTime) || a.endTime.localeCompare(b.endTime),
  );
}

/**
 * Summary line for a modality card: «Seg–Sex · 18:30–20:00».
 * Uses the most common start–end among that modality's slots.
 */
export function modalityScheduleSummary(
  slots: ScheduleSlot[],
  modality: { id: string; slug?: string | null },
  shortLabel: (day: WeekDayCode) => string,
): string | null {
  const matched = slotsForModality(slots, modality);
  if (!matched.length) return null;
  const days = trainingDaysFromSlots(matched);
  const dayPart = formatTrainingDayRange(days, shortLabel);
  const bands = new Map<string, number>();
  for (const slot of matched) {
    const key = `${slot.startTime}|${slot.endTime}`;
    bands.set(key, (bands.get(key) ?? 0) + 1);
  }
  let best = "";
  let bestCount = 0;
  for (const [key, count] of bands) {
    if (count > bestCount) {
      best = key;
      bestCount = count;
    }
  }
  const [start, end] = best.split("|");
  if (!dayPart || !start || !end) return dayPart || null;
  return `${dayPart} · ${start}–${end}`;
}
