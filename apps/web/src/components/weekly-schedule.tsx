"use client";

import { useMemo, useState } from "react";
import { SITE_LIMIT_DEFAULTS } from "@vh/shared";
import type { PublicLocale } from "@/lib/locale";
import { getFormat } from "@/lib/format";
import {
  exceptionForDate,
  filterSlotsByModalityId,
  shouldShowLevelBadges,
  uniqueSlotModalityFilters,
  uniqueTimeBands,
  upcomingExceptionNotice,
  visibleWeekDays,
  type ScheduleException,
  type ScheduleSlot,
  type WeekDayCode,
  type WeekDayColumn,
} from "@/lib/schedule-week";

export type WeeklyScheduleCopy = {
  todayLabel: string;
  filterAll: string;
  closed: string;
  specialHours: string;
  noClasses: string;
  upcomingNotice: string;
  dayPickerLabel: string;
  /** «até» under the start time in the hours column. */
  until?: string;
  /**
   * Weekday names by code (MONDAY…), from t(locale).weekdays on the server: the client
   * component never imports the four-language dictionary.
   */
  weekdays: Record<string, string>;
};

type Props = {
  slots: ScheduleSlot[];
  exceptions: ScheduleException[];
  week: WeekDayColumn[];
  todayYmd: string;
  todayWeekday: WeekDayCode;
  locale: PublicLocale;
  copy: WeeklyScheduleCopy;
  /** Compact home preview vs full /horarios page (same layout, optional class). */
  className?: string;
  /** Optional controlled modality filter (null = all). */
  filterId?: string | null;
  onFilterChange?: (id: string | null) => void;
  /** Days after this week to announce schedule changes (SiteSettings.scheduleNoticeDaysAhead). */
  noticeDaysAhead?: number;
};

function SlotBlock({
  slot,
  showLevel,
}: {
  slot: ScheduleSlot;
  showLevel: boolean;
}) {
  const chips = slot.modalities?.length
    ? slot.modalities
    : slot.modality
      ? [{ id: slot.id, name: slot.modality, slug: "" }]
      : [];
  return (
    <article className="border border-line bg-ink/40 px-2.5 py-2">
      <p className="font-display text-base tracking-wide tabular-nums text-cream">
        {slot.startTime}–{slot.endTime}
      </p>
      {chips.length > 0 ? (
        <ul className="mt-1.5 flex flex-wrap gap-1.5" aria-label="Modalidades">
          {chips.map((m) => (
            <li
              key={m.id}
              className="rounded-sm border border-line-strong px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-cream/85"
            >
              {m.name}
            </li>
          ))}
        </ul>
      ) : null}
      {showLevel && slot.level ? (
        <p className="mt-1 text-[11px] text-muted">{slot.level}</p>
      ) : null}
      {slot.note ? <p className="mt-1 text-[11px] text-muted">{slot.note}</p> : null}
    </article>
  );
}

function ExceptionBlock({
  exception,
  copy,
}: {
  exception: ScheduleException;
  copy: WeeklyScheduleCopy;
}) {
  const closed = exception.kind === "CLOSED";
  return (
    <div
      className={`border px-3 py-3 ${
        closed
          ? "border-red-400/45 bg-red-500/10"
          : "border-amber-400/45 bg-amber-500/10"
      }`}
      role="status"
    >
      <p className="text-xs font-semibold uppercase tracking-widest text-cream/90">
        {closed ? copy.closed : copy.specialHours}
      </p>
      <p className="mt-1 font-semibold">{exception.title}</p>
      {!closed && exception.specialStartTime && exception.specialEndTime ? (
        <p className="mt-1 font-display text-base tabular-nums text-cream/85">
          {exception.specialStartTime}–{exception.specialEndTime}
        </p>
      ) : null}
      {exception.note ? (
        <p className="mt-1 text-sm text-cream/75">{exception.note}</p>
      ) : null}
    </div>
  );
}

function DayColumnBody({
  slots,
  exception,
  showLevel,
  copy,
}: {
  column: WeekDayColumn;
  slots: ScheduleSlot[];
  exception: ScheduleException | null;
  showLevel: boolean;
  copy: WeeklyScheduleCopy;
}) {
  if (exception) {
    return <ExceptionBlock exception={exception} copy={copy} />;
  }
  if (!slots.length) {
    return <p className="px-1 py-2 text-sm text-muted">{copy.noClasses}</p>;
  }
  return (
    <ul className="space-y-2">
      {slots.map((s) => (
        <li key={s.id}>
          <SlotBlock slot={s} showLevel={showLevel} />
        </li>
      ))}
    </ul>
  );
}

export function WeeklySchedule({
  slots,
  exceptions,
  week,
  todayYmd,
  todayWeekday,
  locale,
  copy,
  className,
  filterId: controlledFilterId,
  onFilterChange,
  noticeDaysAhead = SITE_LIMIT_DEFAULTS.scheduleNoticeDaysAhead,
}: Props) {
  const [internalFilterId, setInternalFilterId] = useState<string | null>(null);
  const filterId = onFilterChange ? (controlledFilterId ?? null) : internalFilterId;
  const setFilterId = (id: string | null) => {
    if (onFilterChange) onFilterChange(id);
    else setInternalFilterId(id);
  };
  const [selectedDay, setSelectedDay] = useState<WeekDayCode>(todayWeekday);

  const modalities = useMemo(() => uniqueSlotModalityFilters(slots), [slots]);
  const filteredSlots = useMemo(
    () => filterSlotsByModalityId(slots, filterId),
    [slots, filterId],
  );
  const columns = useMemo(
    () => visibleWeekDays(week, slots, exceptions),
    [week, slots, exceptions],
  );
  const timeBands = useMemo(() => uniqueTimeBands(filteredSlots), [filteredSlots]);
  const showLevel = useMemo(
    () => shouldShowLevelBadges(filteredSlots),
    [filteredSlots],
  );

  const selectedColumn =
    columns.find((c) => c.day === selectedDay) ?? columns[0] ?? null;

  // Keep mobile selection valid when Sunday is hidden or filter changes.
  const effectiveSelected = selectedColumn?.day ?? todayWeekday;

  const { formatDate } = getFormat(locale);
  const notice = useMemo(() => {
    const weekEnd = week[week.length - 1]?.ymd;
    if (!weekEnd) return null;
    return upcomingExceptionNotice(exceptions, weekEnd, noticeDaysAhead);
  }, [exceptions, week, noticeDaysAhead]);

  if (!slots.length && !exceptions.length) {
    return null;
  }

  return (
    <div className={className}>
      {modalities.length > 1 ? (
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label={copy.filterAll}
        >
          <button
            type="button"
            aria-pressed={filterId === null}
            onClick={() => setFilterId(null)}
            className={`inline-flex h-10 min-h-11 items-center rounded-full border px-4 text-xs uppercase tracking-widest transition sm:pointer-fine:min-h-10 ${
              filterId === null
                ? "border-accent bg-accent text-white"
                : "border-line text-muted hover:border-cream/40 hover:text-cream"
            }`}
          >
            {copy.filterAll}
          </button>
          {modalities.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={filterId === m.id}
              onClick={() => setFilterId(m.id)}
              className={`inline-flex h-10 min-h-11 items-center rounded-full border px-4 text-xs uppercase tracking-widest transition sm:pointer-fine:min-h-10 ${
                filterId === m.id
                  ? "border-accent bg-accent text-white"
                  : "border-line text-muted hover:border-cream/40 hover:text-cream"
              }`}
            >
              {m.name}
            </button>
          ))}
        </div>
      ) : null}

      {notice ? (
        <p
          role="status"
          className="mt-6 border border-line bg-ink/50 px-4 py-3 text-sm text-cream/85"
        >
          {copy.upcomingNotice
            .replace("{title}", notice.title)
            .replace("{date}", formatDate(notice.startDate))}
        </p>
      ) : null}

      {/* Mobile day picker */}
      <div className="mt-6 lg:hidden">
        <div
          role="tablist"
          aria-label={copy.dayPickerLabel}
          className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-2"
        >
          {columns.map((col) => {
            const isToday = col.ymd === todayYmd;
            const selected = col.day === effectiveSelected;
            return (
              <button
                key={col.day}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setSelectedDay(col.day)}
                className={`min-h-11 shrink-0 border px-3 py-2 text-sm transition sm:pointer-fine:min-h-0 ${
                  selected
                    ? "border-accent bg-accent/20 text-cream"
                    : isToday
                      ? "border-accent/60 text-cream"
                      : "border-line text-muted"
                }`}
              >
                <span className="font-display tracking-wide">
                  {copy.weekdays[col.day] ?? col.day}
                </span>
                {isToday ? (
                  // Cream on the selected (red-tinted) tab: bright red there is only 4.45:1.
                  <span
                    className={`ml-1.5 text-[10px] uppercase tracking-widest ${
                      selected ? "text-cream" : "text-accent-bright"
                    }`}
                  >
                    {copy.todayLabel}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {selectedColumn ? (
          <div
            className={`mt-4 border p-4 ${
              selectedColumn.ymd === todayYmd ? "border-accent" : "border-line"
            } bg-panel`}
          >
            <DayColumnBody
              column={selectedColumn}
              slots={filteredSlots
                .filter((s) => s.day === selectedColumn.day)
                .sort((a, b) => a.startTime.localeCompare(b.startTime))}
              exception={exceptionForDate(exceptions, selectedColumn.ymd)}
              showLevel={showLevel}
              copy={copy}
            />
          </div>
        ) : null}
      </div>

      {/* Desktop: hours × days table */}
      <div className="mt-6 hidden overflow-x-auto rounded-xl border border-line bg-panel lg:block">
        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="px-3 py-3 text-xs font-semibold uppercase tracking-widest text-muted">
                {/* time column */}
              </th>
              {columns.map((col) => {
                const isToday = col.ymd === todayYmd;
                return (
                  <th
                    key={col.day}
                    scope="col"
                    className={`px-2 py-3 text-center font-display text-lg tracking-wide ${
                      isToday ? "bg-accent-soft text-accent-bright" : "text-cream"
                    }`}
                  >
                    {copy.weekdays[col.day] ?? col.day}
                    {isToday ? (
                      <span className="mt-0.5 block font-sans text-[10px] uppercase tracking-widest">
                        {copy.todayLabel}
                      </span>
                    ) : null}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {timeBands.map((band, bandIndex) => (
              <tr key={`${band.startTime}-${band.endTime}`} className="border-b border-line last:border-0">
                <th
                  scope="row"
                  className="whitespace-nowrap px-3 py-3 align-top font-sans text-cream"
                >
                  <span className="block font-semibold tabular-nums">{band.startTime}</span>
                  <span className="block text-xs text-muted">
                    {copy.until ? `${copy.until} ${band.endTime}` : band.endTime}
                  </span>
                </th>
                {columns.map((col) => {
                  const isToday = col.ymd === todayYmd;
                  const exception = exceptionForDate(exceptions, col.ymd);
                  const cellSlots = filteredSlots.filter(
                    (s) =>
                      s.day === col.day &&
                      s.startTime === band.startTime &&
                      s.endTime === band.endTime,
                  );
                  return (
                    <td
                      key={`${col.day}-${band.startTime}`}
                      className={`px-2 py-2 align-top ${isToday ? "bg-accent-soft/40" : ""}`}
                    >
                      {exception && bandIndex === 0 ? (
                        <ExceptionBlock exception={exception} copy={copy} />
                      ) : null}
                      {!exception && cellSlots.length > 0 ? (
                        <ul className="flex flex-col gap-1.5">
                          {cellSlots.flatMap((slot) => {
                            const chips = slot.modalities?.length
                              ? slot.modalities
                              : slot.modality
                                ? [{ id: slot.id, name: slot.modality, slug: "" }]
                                : [];
                            return chips.map((m) => (
                              <li
                                key={`${slot.id}-${m.id}`}
                                className="rounded-md border border-line border-l-2 border-l-accent bg-ink/50 px-2 py-1.5 text-[11px] uppercase tracking-wide text-cream/90"
                              >
                                {m.name}
                                {showLevel && slot.level ? (
                                  <span className="mt-0.5 block normal-case tracking-normal text-muted">
                                    {slot.level}
                                  </span>
                                ) : null}
                              </li>
                            ));
                          })}
                        </ul>
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            ))}
            {!timeBands.length ? (
              <tr>
                <td
                  colSpan={columns.length + 1}
                  className="px-4 py-6 text-center text-muted"
                >
                  {copy.noClasses}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
