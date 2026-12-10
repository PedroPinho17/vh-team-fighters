import { publicGet } from "@/lib/api";
import { getRequestLocale } from "@/lib/locale-server";
import { t } from "@/lib/i18n";
import {
  scheduleExceptionQueryRange,
  slotsForModality,
  withLocalizedSlotModalities,
  type ScheduleException,
  type ScheduleSlot,
} from "@/lib/schedule-week";
import type { Metadata } from "next";
import { getSiteContent } from "@/lib/site-content";
import { HorariosSchedule } from "@/components/horarios-schedule";

export async function generateMetadata(): Promise<Metadata> {
  const copy = t(await getRequestLocale()).schedule;
  return { title: copy.title, description: copy.intro };
}

export default async function HorariosPage() {
  const locale = await getRequestLocale();
  const copy = t(locale);
  const scheduleCopy = copy.schedule;
  const exceptionRange = scheduleExceptionQueryRange();
  const nowIso = new Date().toISOString();
  const [rawSlots, exceptions, content] = await Promise.all([
    publicGet<ScheduleSlot[]>("/api/public/schedule").catch(() => [] as ScheduleSlot[]),
    publicGet<ScheduleException[]>(
      `/api/public/schedule-exceptions?from=${exceptionRange.from}&to=${exceptionRange.to}`,
    ).catch(() => [] as ScheduleException[]),
    getSiteContent(),
  ]);
  const catalog = content.modalities
    .filter((m) => m.published !== false && m.slug)
    .map((m) => ({ id: m.id, name: m.name, slug: m.slug }));
  const slots = withLocalizedSlotModalities(rawSlots, catalog);
  const modalityBlocks = catalog
    .map((m) => {
      const items = slotsForModality(slots, m);
      return { id: m.id, name: m.name, slug: m.slug, slots: items };
    })
    .filter((b) => b.slots.length > 0);

  return (
    <div className="bg-ink text-cream">
      <div className="mx-auto max-w-6xl px-5 pb-20 pt-10 md:pt-14">
        <h1 id="top" className="scroll-mt-24 font-display text-6xl tracking-wide">
          {scheduleCopy.title}
        </h1>
        <p className="mt-3 max-w-2xl text-cream/85">{scheduleCopy.intro}</p>

        {!slots.length && !exceptions.length ? (
          <p className="mt-12 border border-line bg-panel p-6 text-muted">
            {scheduleCopy.empty}
          </p>
        ) : (
          <HorariosSchedule
            locale={locale}
            slots={slots}
            exceptions={exceptions}
            week={exceptionRange.week}
            todayYmd={exceptionRange.todayYmd}
            todayWeekday={exceptionRange.todayWeekday}
            nowIso={nowIso}
            weeklyCopy={{
              todayLabel: copy.home.today,
              filterAll: scheduleCopy.filterAll,
              closed: scheduleCopy.closed,
              specialHours: scheduleCopy.specialHours,
              noClasses: scheduleCopy.noClasses,
              upcomingNotice: scheduleCopy.upcomingNotice,
              dayPickerLabel: scheduleCopy.dayPickerLabel,
            }}
            modalityBlocks={modalityBlocks}
          />
        )}
      </div>
    </div>
  );
}
