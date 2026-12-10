"use client";

import { useMemo, useState } from "react";
import type { PublicLocale } from "@/lib/locale";
import { weekdayLabel } from "@/lib/i18n";
import { getFormat } from "@/lib/format";
import {
  exceptionForDate,
  filterSlotsByModalityId,
  shouldShowLevelBadges,
  uniqueSlotModalityFilters,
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
    return upcomingExceptionNotice(exceptions, weekEnd, 14);
  }, [exceptions, week]);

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
            className={`min-h-11 border px-3 py-1.5 text-xs uppercase tracking-widest transition sm:pointer-fine:min-h-0 ${
              filterId === null
                ? "border-accent bg-accent/20 text-cream"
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
              className={`min-h-11 border px-3 py-1.5 text-xs uppercase tracking-widest transition sm:pointer-fine:min-h-0 ${
                filterId === m.id
                  ? "border-accent bg-accent/20 text-cream"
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
                  {weekdayLabel(col.day, locale)}
                </span>
                {isToday ? (
                  <span className="ml-1.5 text-[10px] uppercase tracking-widest text-accent-bright">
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

      {/* Desktop weekly grid */}
      <div
        className="mt-6 hidden items-start gap-3 lg:grid"
        style={{
          gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))`,
        }}
      >
        {columns.map((col) => {
          const isToday = col.ymd === todayYmd;
          const daySlots = filteredSlots
            .filter((s) => s.day === col.day)
            .sort((a, b) => a.startTime.localeCompare(b.startTime));
          const exception = exceptionForDate(exceptions, col.ymd);
          return (
            <section
              key={col.day}
              className={`min-w-0 border bg-panel p-3 ${
                isToday ? "border-accent" : "border-line"
              }`}
            >
              <header className="mb-3 border-b border-line pb-2">
                <h3 className="font-display text-xl tracking-wide">
                  {weekdayLabel(col.day, locale)}
                  {isToday ? (
                    <span className="ml-2 align-middle text-[10px] font-sans uppercase tracking-widest text-accent-bright">
                      {copy.todayLabel}
                    </span>
                  ) : null}
                </h3>
              </header>
              <DayColumnBody
                column={col}
                slots={daySlots}
                exception={exception}
                showLevel={showLevel}
                copy={copy}
              />
            </section>
          );
        })}
      </div>
    </div>
  );
}
