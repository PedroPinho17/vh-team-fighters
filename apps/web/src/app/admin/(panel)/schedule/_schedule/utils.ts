import { dayLabels } from "@/lib/utils";
import { normalizeTextInput } from "@/lib/form-ux";
import { formatDate } from "@/lib/format";
import { lisbonTodayYmd, WEEK_DAY_ORDER, type WeekDayCode } from "@/lib/schedule-week";
import { isEndAfterStart } from "@/lib/schedule-form";
import type { Slot, ExceptionKind, ScheduleExceptionRow } from "./types";

export const SELECT_CLASS =
  "h-11 rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60";

export function emptySlotForm(nextOrder = 1) {
  return {
    days: ["MONDAY"] as WeekDayCode[],
    day: "MONDAY" as WeekDayCode,
    startTime: "19:00",
    endTime: "20:30",
    modality: "",
    modalityIds: [] as string[],
    level: "",
    sortOrder: String(nextOrder),
    published: true,
    endTouched: false,
  };
}

export function emptyExceptionForm(today = lisbonTodayYmd()) {
  return {
    startDate: today,
    endDate: today,
    kind: "CLOSED" as ExceptionKind,
    title: "",
    note: "",
    specialStartTime: "",
    specialEndTime: "",
    published: true,
  };
}

export function modalityIdsOf(s: Slot): string[] {
  if (s.modalityIds?.length) return [...s.modalityIds];
  if (s.modalities?.length) return s.modalities.map((m) => m.id);
  if (s.modalityId) return [s.modalityId];
  return [];
}

export function formatExceptionDates(row: ScheduleExceptionRow): string {
  const start = formatDate(row.startDate);
  if (row.endDate === row.startDate) return start;
  return `${start} – ${formatDate(row.endDate)}`;
}

/** Slot form fields the overlap check reads. */
type OverlapForm = {
  startTime: string;
  endTime: string;
  day: WeekDayCode;
  days: WeekDayCode[];
  modality: string;
  modalityIds: string[];
};

/** Warnings for slots of the same modality that overlap the one being edited; null when none. */
export function scheduleOverlapWarnings(
  slotForm: OverlapForm,
  slots: Slot[],
  editingSlotId: string | null,
): string[] | null {
  if (
    !slotForm.startTime ||
    !slotForm.endTime ||
    !isEndAfterStart(slotForm.startTime, slotForm.endTime)
  ) {
    return null;
  }
  const days = editingSlotId ? [slotForm.day] : slotForm.days;
  const warnings: string[] = [];
  for (const day of days) {
    for (const other of slots) {
      if (editingSlotId && other.id === editingSlotId) continue;
      if (other.day !== day) continue;
      if (!(slotForm.startTime < other.endTime && other.startTime < slotForm.endTime)) continue;
      const otherIds = modalityIdsOf(other);
      if (slotForm.modalityIds.length && otherIds.length) {
        const shared = slotForm.modalityIds.filter((id) => otherIds.includes(id));
        if (!shared.length) continue;
      } else if (slotForm.modalityIds.length || otherIds.length) {
        continue;
      } else if (
        normalizeTextInput(slotForm.modality).toLowerCase() !==
        normalizeTextInput(other.modality).toLowerCase()
      ) {
        continue;
      }
      warnings.push(
        `${dayLabels[day] ?? day}: sobreposição com ${other.startTime}–${other.endTime} (${other.modality}).`,
      );
    }
  }
  return warnings.length ? warnings : null;
}

/** Exceptions still to come (soonest first) and past ones (latest first). */
export function splitExceptions(exceptions: ScheduleExceptionRow[], todayYmd: string) {
  const upcoming: ScheduleExceptionRow[] = [];
  const past: ScheduleExceptionRow[] = [];
  for (const row of exceptions) {
    if (row.endDate >= todayYmd) upcoming.push(row);
    else past.push(row);
  }
  upcoming.sort((a, b) => a.startDate.localeCompare(b.startDate) || a.endDate.localeCompare(b.endDate));
  past.sort((a, b) => b.endDate.localeCompare(a.endDate) || b.startDate.localeCompare(a.startDate));
  return { upcomingExceptions: upcoming, pastExceptions: past };
}

/** Weekly grid: the days that have slots, each sorted by order then start time. */
export function groupSlotsByDay(slots: Slot[]) {
  return WEEK_DAY_ORDER.map((day) => ({
    day,
    items: slots
      .filter((s) => s.day === day)
      .sort(
        (a, b) =>
          (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.startTime.localeCompare(b.startTime),
      ),
  })).filter((g) => g.items.length > 0);
}
