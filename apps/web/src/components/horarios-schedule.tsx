"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { PublicLocale } from "@/lib/locale";
import { CONTACT_HOME_COPY } from "@/lib/i18n/contact-home";
import { localize } from "@/lib/i18n/pack";
import { SCHEDULE_COPY, weekdayLabel, weekdayShortLabel } from "@/lib/i18n/schedule";
import { SITE_SHELL_COPY } from "@/lib/i18n/site-shell";
import { getFormat } from "@/lib/format";
import { mapsSearchUrl } from "@/lib/maps";
import { compactScheduleLines } from "@/lib/schedule-grouping";
import {
  formatTrainingDayRange,
  nextUpcomingTraining,
  trainingDaysFromSlots,
  type ScheduleException,
  type ScheduleSlot,
  type WeekDayCode,
  type WeekDayColumn,
} from "@/lib/schedule-week";
import { WeeklySchedule, type WeeklyScheduleCopy } from "@/components/weekly-schedule";
import { useBrand } from "@/components/brand-provider";

type ModalityBlock = {
  id: string;
  name: string;
  slug: string;
  slots: ScheduleSlot[];
  level?: string | null;
};

type FitnessModality = { id: string; name: string };

type OpeningHour = {
  day: string;
  open?: string;
  close?: string;
  closed?: boolean;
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
  fitnessModalities?: FitnessModality[];
  openingHours?: OpeningHour[];
  address?: string | null;
  waDigits?: string | null;
  phone?: string | null;
  /** SiteSettings.scheduleNoticeDaysAhead (default 14). */
  noticeDaysAhead?: number;
};

type ViewMode = "week" | "modality";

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
  fitnessModalities = [],
  openingHours = [],
  address,
  waDigits,
  phone,
  noticeDaysAhead,
}: Props) {
  const brand = useBrand();
  const copy = localize(
    {
      howToGet: SITE_SHELL_COPY.howToGet,
      contact: CONTACT_HOME_COPY.contact,
      home: CONTACT_HOME_COPY.home,
      schedule: SCHEDULE_COPY.schedule,
    },
    locale,
    brand,
  );
  const scheduleCopy = copy.schedule;
  const { formatList } = getFormat(locale);
  const [filterId, setFilterId] = useState<string | null>(null);
  const [view, setView] = useState<ViewMode>("week");

  const next = useMemo(
    () => nextUpcomingTraining(slots, exceptions, new Date(nowIso)),
    [slots, exceptions, nowIso],
  );

  const dayNum = next?.ymd ? Number(next.ymd.slice(-2)) : null;
  const modalitiesLabel = next?.modalities.length
    ? formatList(next.modalities) || next.modalities.join(", ")
    : "";

  return (
    <div>
      <div
        className="mt-8 flex flex-col gap-4 rounded-2xl border border-line bg-panel p-5 md:flex-row md:items-center md:justify-between"
        role="status"
        data-testid="next-training-banner"
      >
        <div className="flex min-w-0 items-start gap-4">
          {next && dayNum != null ? (
            <div className="flex h-16 w-14 shrink-0 flex-col items-center justify-center rounded-md bg-accent text-white">
              <span className="text-[10px] font-semibold uppercase tracking-widest">
                {weekdayShortLabel(next.day, locale)}
              </span>
              <span className="font-display text-3xl leading-none">{dayNum}</span>
            </div>
          ) : null}
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-widest text-accent-bright">
              {next?.relative === "today"
                ? scheduleCopy.nextTrainingToday
                : scheduleCopy.nextTraining}
            </p>
            {next ? (
              <>
                <p className="mt-1 font-display text-2xl tracking-wide text-cream md:text-3xl">
                  {next.startTime}–{next.endTime}
                  {modalitiesLabel ? ` · ${modalitiesLabel}` : ""}
                </p>
                {address ? (
                  <p className="mt-1 text-sm text-muted">{address}</p>
                ) : null}
              </>
            ) : (
              <p className="mt-2 text-sm text-muted">{scheduleCopy.nextTrainingEmpty}</p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/contactos"
            className="inline-flex min-h-11 items-center rounded-md bg-accent px-5 text-sm font-semibold text-white hover:bg-accent-strong"
          >
            {next?.relative === "today" ? scheduleCopy.tryToday : scheduleCopy.freeClass}
          </Link>
          {address ? (
            <a
              href={mapsSearchUrl(address)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center rounded-md border border-line-strong px-5 text-sm font-semibold text-cream hover:border-accent"
            >
              {copy.howToGet}
            </a>
          ) : null}
        </div>
      </div>

      <div className="mt-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1">
          {/* Filters live inside WeeklySchedule for week view; modality view has its own table */}
        </div>
        <div
          className="inline-flex rounded-lg border border-line p-1"
          role="group"
          aria-label={scheduleCopy.viewToggleLabel}
        >
          <button
            type="button"
            aria-pressed={view === "week"}
            onClick={() => setView("week")}
            className={`inline-flex min-h-11 items-center rounded-md px-4 text-xs uppercase tracking-widest transition ${
              view === "week" ? "bg-accent text-white" : "text-muted hover:text-cream"
            }`}
          >
            {scheduleCopy.viewWeek}
          </button>
          <button
            type="button"
            aria-pressed={view === "modality"}
            onClick={() => setView("modality")}
            className={`inline-flex min-h-11 items-center rounded-md px-4 text-xs uppercase tracking-widest transition ${
              view === "modality" ? "bg-accent text-white" : "text-muted hover:text-cream"
            }`}
          >
            {scheduleCopy.viewByModality}
          </button>
        </div>
      </div>

      {view === "week" ? (
        <>
          <WeeklySchedule
            className="mt-6"
            slots={slots}
            exceptions={exceptions}
            week={week}
            todayYmd={todayYmd}
            todayWeekday={todayWeekday}
            locale={locale}
            copy={weeklyCopy}
            filterId={filterId}
            onFilterChange={setFilterId}
            noticeDaysAhead={noticeDaysAhead}
          />
          <p className="mt-4 text-sm text-muted">{scheduleCopy.coachNote}</p>
        </>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-xl border border-line bg-panel" data-testid="modality-summary">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs uppercase tracking-widest text-muted">
                <th className="px-4 py-3">{scheduleCopy.modality}</th>
                <th className="px-4 py-3">{scheduleCopy.daysColumn}</th>
                <th className="px-4 py-3">{scheduleCopy.time}</th>
                <th className="px-4 py-3">{scheduleCopy.level}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {modalityBlocks.map((block) => {
                const days = formatTrainingDayRange(trainingDaysFromSlots(block.slots), (d) =>
                  weekdayShortLabel(d, locale),
                );
                const lines = compactScheduleLines(block.slots, locale);
                const time = lines[0]?.split(" · ").slice(-1)[0] ?? "—";
                const level =
                  block.slots.map((s) => s.level?.trim()).find(Boolean) || scheduleCopy.allLevels;
                return (
                  <tr key={block.id} id={block.slug} className="scroll-mt-24 border-b border-line last:border-0">
                    <td className="px-4 py-3 font-semibold text-cream">{block.name}</td>
                    <td className="px-4 py-3 text-cream/85">{days}</td>
                    <td className="px-4 py-3 tabular-nums text-cream/85">{time}</td>
                    <td className="px-4 py-3 text-muted">{level}</td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href="/contactos"
                        className="inline-flex min-h-11 items-center text-sm text-accent-bright hover:text-cream"
                      >
                        {scheduleCopy.freeClass}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {(fitnessModalities.length > 0 || openingHours.length > 0) && (
        <div className="mt-16 grid gap-6 lg:grid-cols-2">
          {fitnessModalities.length > 0 ? (
            <section className="rounded-xl border border-line bg-panel p-5">
              <h2 className="font-display text-3xl tracking-wide">{scheduleCopy.fitnessTitle}</h2>
              <p className="mt-2 text-sm text-muted">{scheduleCopy.fitnessIntro}</p>
              <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                {fitnessModalities.map((m) => (
                  <li key={m.id} className="rounded-lg border border-line bg-ink px-4 py-3">
                    <p className="font-semibold text-cream">{m.name}</p>
                    <p className="mt-1 text-xs text-muted">{scheduleCopy.fitnessScheduleTbd}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {openingHours.length > 0 ? (
            <section className="rounded-xl border border-line bg-panel p-5">
              <h2 className="font-display text-3xl tracking-wide">{scheduleCopy.gymHoursTitle}</h2>
              <ul className="mt-5 space-y-2 text-sm">
                {openingHours.map((h) => (
                  <li key={h.day} className="flex justify-between gap-3 border-b border-line py-2 last:border-0">
                    <span className="font-semibold">{weekdayLabel(h.day, locale)}</span>
                    <span className="text-cream/85">
                      {h.closed ? copy.contact.closed : `${h.open}–${h.close}`}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      )}

      <section className="mt-16 rounded-none bg-accent px-5 py-10 text-white md:rounded-2xl md:px-8" data-testid="horarios-cta">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="font-display text-4xl tracking-wide md:text-5xl">{scheduleCopy.ctaTitle}</h2>
            <p className="mt-2 text-white">{scheduleCopy.ctaBody}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/contactos"
              className="inline-flex min-h-12 items-center rounded-md bg-ink px-6 font-semibold text-cream"
            >
              {copy.home.freeClassBandCta}
            </Link>
            {waDigits ? (
              <a
                href={`https://wa.me/${waDigits}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-12 items-center rounded-md border border-white/70 px-6 font-semibold"
              >
                {copy.home.whatsapp}
                {phone ? ` ${phone}` : ""}
              </a>
            ) : null}
          </div>
        </div>
      </section>
    </div>
  );
}
