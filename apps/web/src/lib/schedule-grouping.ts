import type { PublicLocale } from "@/lib/locale";
import { localize } from "@/lib/i18n/pack";
import { SCHEDULE_COPY } from "@/lib/i18n/schedule";
import {
  WEEK_DAY_ORDER,
  type ScheduleSlot,
  type WeekDayCode,
} from "@/lib/schedule-week";

export type ScheduleSlotLike = Pick<
  ScheduleSlot,
  "day" | "startTime" | "endTime" | "level"
>;

export type GroupedScheduleRow = {
  days: WeekDayCode[];
  startTime: string;
  endTime: string;
  level: string | null;
};

const DEFAULT_LEVEL_RE =
  /^(todos os n[ií]veis|all levels|todos los niveles|tous les niveaux)$/i;

/** Normalize level for grouping: trim, collapse default “all levels” wording to empty. */
export function normalizeScheduleLevel(level?: string | null): string {
  const raw = (level ?? "").trim();
  if (!raw || DEFAULT_LEVEL_RE.test(raw)) return "";
  return raw;
}

function asWeekDay(day: string): WeekDayCode | null {
  return (WEEK_DAY_ORDER as readonly string[]).includes(day) ? (day as WeekDayCode) : null;
}

function dayIndex(day: WeekDayCode): number {
  return WEEK_DAY_ORDER.indexOf(day);
}

/**
 * Collapse a set of weekdays into a compact localized label.
 * - 3+ consecutive days → range (`Seg a Sex` / `Mon–Fri` / …)
 * - 2 consecutive or non-consecutive → comma list (`Seg, Qua, Sex`)
 */
export function formatCollapsedDays(days: WeekDayCode[], locale: PublicLocale): string {
  const unique = [...new Set(days)]
    .filter((d) => dayIndex(d) >= 0)
    .sort((a, b) => dayIndex(a) - dayIndex(b));
  if (!unique.length) return "";

  const short: Record<string, string> = localize(SCHEDULE_COPY.weekdaysShort, locale);
  const rangeJoiner = localize(SCHEDULE_COPY.schedule.dayRangeJoiner, locale);
  const label = (d: WeekDayCode) => short[d] ?? d;

  const runs: WeekDayCode[][] = [];
  let run: WeekDayCode[] = [unique[0]];
  for (let i = 1; i < unique.length; i++) {
    const prev = unique[i - 1];
    const cur = unique[i];
    if (dayIndex(cur) === dayIndex(prev) + 1) {
      run.push(cur);
    } else {
      runs.push(run);
      run = [cur];
    }
  }
  runs.push(run);

  return runs
    .map((r) => {
      if (r.length >= 3) {
        return rangeJoiner.replace("{start}", label(r[0])).replace("{end}", label(r[r.length - 1]));
      }
      return r.map(label).join(", ");
    })
    .join(", ");
}

/**
 * Collapse slots that share the same start/end/level across weekdays into compact rows,
 * sorted chronologically (earliest weekday, then start time).
 */
export function groupIdenticalScheduleSlots(slots: ScheduleSlotLike[]): GroupedScheduleRow[] {
  const buckets = new Map<string, GroupedScheduleRow>();

  for (const slot of slots) {
    const day = asWeekDay(slot.day);
    if (!day) continue;
    const level = normalizeScheduleLevel(slot.level) || null;
    const key = `${slot.startTime}|${slot.endTime}|${level ?? ""}`;
    const existing = buckets.get(key);
    if (existing) {
      if (!existing.days.includes(day)) existing.days.push(day);
    } else {
      buckets.set(key, {
        days: [day],
        startTime: slot.startTime,
        endTime: slot.endTime,
        level,
      });
    }
  }

  const rows = [...buckets.values()].map((row) => ({
    ...row,
    days: [...row.days].sort((a, b) => dayIndex(a) - dayIndex(b)),
  }));

  rows.sort(
    (a, b) =>
      dayIndex(a.days[0]) - dayIndex(b.days[0]) ||
      a.startTime.localeCompare(b.startTime) ||
      a.endTime.localeCompare(b.endTime) ||
      (a.level ?? "").localeCompare(b.level ?? ""),
  );

  return rows;
}

/** One compact display line: `Seg a Sex · 18:30–20:00 · Todos os níveis`. */
export function formatGroupedScheduleLine(
  row: GroupedScheduleRow,
  locale: PublicLocale,
  fallbackLevel?: string,
): string {
  const daysLabel = formatCollapsedDays(row.days, locale);
  const time = `${row.startTime}–${row.endTime}`;
  const level =
    row.level ||
    fallbackLevel ||
    localize(SCHEDULE_COPY.schedule.allLevels, locale);
  return `${daysLabel} · ${time} · ${level}`;
}

/** Group + format for modality cards. */
export function compactScheduleLines(
  slots: ScheduleSlotLike[],
  locale: PublicLocale,
): string[] {
  return groupIdenticalScheduleSlots(slots).map((row) =>
    formatGroupedScheduleLine(row, locale),
  );
}
