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
import { getSiteContent, siteLimit, whatsappDigits } from "@/lib/site-content";
import { HorariosSchedule } from "@/components/horarios-schedule";
import type { HomeContact } from "@/components/home/types";
import { WEEK_DAY_ORDER } from "@/lib/schedule-week";

export async function generateMetadata(): Promise<Metadata> {
  const copy = t(await getRequestLocale()).schedule;
  return { title: copy.title, description: copy.intro };
}

export default async function HorariosPage() {
  const locale = await getRequestLocale();
  const copy = t(locale);
  const scheduleCopy = copy.schedule;
  // Settings first (same cached request as the layout): the notice window sets the fetch range.
  const content = await getSiteContent();
  const noticeDaysAhead = siteLimit(content.settings, "scheduleNoticeDaysAhead");
  const exceptionRange = scheduleExceptionQueryRange(undefined, noticeDaysAhead);
  const nowIso = new Date().toISOString();
  const [rawSlots, exceptions, contact] = await Promise.all([
    publicGet<ScheduleSlot[]>("/api/public/schedule").catch(() => [] as ScheduleSlot[]),
    publicGet<ScheduleException[]>(
      `/api/public/schedule-exceptions?from=${exceptionRange.from}&to=${exceptionRange.to}`,
    ).catch(() => [] as ScheduleException[]),
    publicGet<HomeContact>("/api/public/contact").catch(() => null),
  ]);
  const published = content.modalities.filter((m) => m.published !== false && m.slug);
  const catalog = published.map((m) => ({ id: m.id, name: m.name, slug: m.slug }));
  const slots = withLocalizedSlotModalities(rawSlots, catalog);
  const modalityBlocks = catalog
    .map((m) => {
      const items = slotsForModality(slots, m);
      return { id: m.id, name: m.name, slug: m.slug, slots: items };
    })
    .filter((b) => b.slots.length > 0);
  const withSlots = new Set(modalityBlocks.map((b) => b.id));
  const fitnessModalities = published
    .filter((m) => !withSlots.has(m.id))
    .map((m) => ({ id: m.id, name: m.name }));
  const openingHours = [...(contact?.openingHours ?? [])].sort(
    (a, b) =>
      WEEK_DAY_ORDER.indexOf(a.day as (typeof WEEK_DAY_ORDER)[number]) -
      WEEK_DAY_ORDER.indexOf(b.day as (typeof WEEK_DAY_ORDER)[number]),
  );
  const address = contact?.address?.trim() || null;
  const phone = contact?.phone?.trim() || null;
  const waDigits = whatsappDigits(content.settings?.associationWhatsapp) || whatsappDigits(phone);

  return (
    <div className="bg-ink text-cream">
      <div className="mx-auto max-w-[1200px] px-6 pb-20 pt-10 md:pt-14">
        <h1 id="top" className="scroll-mt-24 font-display text-6xl tracking-wide md:text-7xl lg:text-[5.5rem]">
          {scheduleCopy.title}
        </h1>
        <p className="mt-3 max-w-2xl text-lg text-cream/85">{scheduleCopy.intro}</p>

        {!slots.length && !exceptions.length ? (
          <p className="mt-12 rounded-xl border border-line bg-panel p-6 text-muted">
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
              until: copy.home.until,
              weekdays: copy.weekdays,
            }}
            modalityBlocks={modalityBlocks}
            fitnessModalities={fitnessModalities}
            openingHours={openingHours}
            address={address}
            waDigits={waDigits}
            phone={phone}
            noticeDaysAhead={noticeDaysAhead}
          />
        )}
      </div>
    </div>
  );
}
