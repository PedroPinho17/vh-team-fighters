"use client";

import Link from "next/link";
import type { PublicLocale } from "@/lib/locale";
import { WeeklySchedule, type WeeklyScheduleCopy } from "@/components/weekly-schedule";
import type {
  ScheduleException,
  ScheduleSlot,
  WeekDayCode,
  WeekDayColumn,
} from "@/lib/schedule-week";

type Props = {
  slots: ScheduleSlot[];
  exceptions: ScheduleException[];
  week: WeekDayColumn[];
  todayYmd: string;
  todayWeekday: WeekDayCode;
  locale: PublicLocale;
  title: string;
  empty: string;
  fullLink: string;
  copy: WeeklyScheduleCopy;
  /** SiteSettings.scheduleNoticeDaysAhead (default 14). */
  noticeDaysAhead?: number;
};

export function HomeSchedulePreview({
  slots,
  exceptions,
  week,
  todayYmd,
  todayWeekday,
  locale,
  title,
  empty,
  fullLink,
  copy,
  noticeDaysAhead,
}: Props) {
  if (!slots.length && !exceptions.length) {
    return (
      <section className="border-b border-line bg-panel text-cream">
        <div className="mx-auto max-w-[1200px] px-6 py-16 md:py-20">
          <h2 className="font-display text-5xl tracking-wide">{title}</h2>
          <p className="mt-6 rounded-xl border border-line bg-ink px-5 py-6 text-muted">{empty}</p>
        </div>
      </section>
    );
  }

  return (
    <section className="border-b border-line bg-panel text-cream">
      <div className="mx-auto max-w-[1200px] px-6 py-16 md:py-24">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="font-display text-5xl tracking-wide md:text-6xl">{title}</h2>
          <Link
            href="/horarios"
            className="inline-flex min-h-11 items-center text-sm uppercase tracking-widest text-accent-bright hover:text-cream"
          >
            {fullLink}
            <span aria-hidden className="ml-2">
              →
            </span>
          </Link>
        </div>

        <WeeklySchedule
          className="mt-8"
          slots={slots}
          exceptions={exceptions}
          week={week}
          todayYmd={todayYmd}
          todayWeekday={todayWeekday}
          locale={locale}
          copy={copy}
          noticeDaysAhead={noticeDaysAhead}
        />
      </div>
    </section>
  );
}
