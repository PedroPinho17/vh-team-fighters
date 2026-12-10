"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { PublicLocale } from "@/lib/locale";
import { t, weekdayLabel } from "@/lib/i18n";
import { getFormat } from "@/lib/format";
import { compactScheduleLines } from "@/lib/schedule-grouping";
import {
  nextUpcomingTraining,
  type ScheduleException,
  type ScheduleSlot,
  type WeekDayCode,
  type WeekDayColumn,
} from "@/lib/schedule-week";
import { WeeklySchedule, type WeeklyScheduleCopy } from "@/components/weekly-schedule";

type ModalityBlock = {
  id: string;
  name: string;
  slug: string;
  slots: ScheduleSlot[];
};

type Props = {
  locale: PublicLocale;
  slots: ScheduleSlot[];
  exceptions: ScheduleException[];
  week: WeekDayColumn[];
  todayYmd: string;
  todayWeekday: WeekDayCode;
  /** Server-computed “now” so SSR and hydration agree. */
  nowIso: string;
  weeklyCopy: WeeklyScheduleCopy;
  modalityBlocks: ModalityBlock[];
};

export function HorariosSchedule({
  locale,
  slots,
  exceptions,
  week,
  todayYmd,
  todayWeekday,
  nowIso,
  weeklyCopy,
  modalityBlocks,
}: Props) {
  const copy = t(locale);
  const scheduleCopy = copy.schedule;
  const { formatList } = getFormat(locale);
  const [filterId, setFilterId] = useState<string | null>(null);

  const next = useMemo(
    () => nextUpcomingTraining(slots, exceptions, new Date(nowIso)),
    [slots, exceptions, nowIso],
  );

  const whenLabel = next
    ? next.relative === "today"
      ? copy.home.today
      : next.relative === "tomorrow"
        ? copy.home.tomorrow
        : weekdayLabel(next.day, locale)
    : "";

  const nextLine = next
    ? scheduleCopy.nextTrainingLine
        .replace("{when}", whenLabel)
        .replace("{time}", `${next.startTime}–${next.endTime}`)
        .replace(
          "{modalities}",
          next.modalities.length
            ? formatList(next.modalities) || next.modalities.join(", ")
            : scheduleCopy.modality,
        )
    : null;

  function toggleModalityFilter(id: string) {
    setFilterId((prev) => (prev === id ? null : id));
  }

  return (
    <div>
      <div
        className="mt-8 border border-line bg-panel px-4 py-4 sm:px-5"
        role="status"
        data-testid="next-training-banner"
      >
        <p className="text-xs uppercase tracking-widest text-accent-bright">
          {scheduleCopy.nextTraining}
        </p>
        {nextLine ? (
          <p className="mt-2 text-base text-cream/90 sm:text-lg">{nextLine}</p>
        ) : (
          <p className="mt-2 text-sm text-muted">{scheduleCopy.nextTrainingEmpty}</p>
        )}
      </div>

      <WeeklySchedule
        className="mt-10"
        slots={slots}
        exceptions={exceptions}
        week={week}
        todayYmd={todayYmd}
        todayWeekday={todayWeekday}
        locale={locale}
        copy={weeklyCopy}
        filterId={filterId}
        onFilterChange={setFilterId}
      />

      {modalityBlocks.length > 0 ? (
        <section className="mt-16" data-testid="modality-summary">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="font-display text-3xl tracking-wide">
              {scheduleCopy.modalitySummary}
            </h2>
            <div className="flex flex-wrap gap-4 text-xs uppercase tracking-widest">
              <Link
                href="/modalidades"
                className="inline-flex min-h-11 items-center text-accent-bright hover:text-cream"
              >
                {scheduleCopy.modalitySummaryLink}
              </Link>
              <Link
                href="/contactos"
                className="inline-flex min-h-11 items-center text-muted hover:text-cream"
              >
                {scheduleCopy.enrollLink}
              </Link>
            </div>
          </div>

          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {modalityBlocks.map((block) => {
              const lines = compactScheduleLines(block.slots, locale);
              const active = filterId === block.id;
              return (
                <li key={block.id} id={block.slug} className="scroll-mt-24">
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleModalityFilter(block.id)}
                    className={`flex h-full w-full flex-col border p-4 text-left transition ${
                      active
                        ? "border-accent bg-accent/15"
                        : "border-line bg-panel hover:border-cream/35"
                    }`}
                    data-testid="modality-summary-card"
                  >
                    <span className="font-display text-2xl tracking-wide text-cream">
                      {block.name}
                    </span>
                    <ul className="mt-3 space-y-1.5">
                      {lines.map((line) => (
                        <li key={line} className="text-sm text-cream/80">
                          {line}
                        </li>
                      ))}
                    </ul>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
