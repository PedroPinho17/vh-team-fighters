import { publicGet } from "@/lib/api";
import { getRequestLocale } from "@/lib/locale-server";
import { t, weekdayLabel } from "@/lib/i18n";
import {
  groupSlotsByDay,
  scheduleExceptionQueryRange,
  withLocalizedSlotModalities,
  type ScheduleException,
  type ScheduleSlot,
} from "@/lib/schedule-week";
import type { Metadata } from "next";
import { getSiteContent } from "@/lib/site-content";
import { WeeklySchedule } from "@/components/weekly-schedule";

export async function generateMetadata(): Promise<Metadata> {
  const copy = t(await getRequestLocale()).schedule;
  return { title: copy.title, description: copy.intro };
}

export default async function HorariosPage() {
  const locale = await getRequestLocale();
  const copy = t(locale);
  const scheduleCopy = copy.schedule;
  const exceptionRange = scheduleExceptionQueryRange();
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
      const items = slots.filter((s) =>
        s.modalities?.some((mod) => mod.id === m.id || mod.slug === m.slug),
      );
      return { modality: m, byDay: groupSlotsByDay(items) };
    })
    .filter((b) => b.byDay.length > 0);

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
          <WeeklySchedule
            className="mt-12"
            slots={slots}
            exceptions={exceptions}
            week={exceptionRange.week}
            todayYmd={exceptionRange.todayYmd}
            todayWeekday={exceptionRange.todayWeekday}
            locale={locale}
            copy={{
              todayLabel: copy.home.today,
              filterAll: scheduleCopy.filterAll,
              closed: scheduleCopy.closed,
              specialHours: scheduleCopy.specialHours,
              noClasses: scheduleCopy.noClasses,
              upcomingNotice: scheduleCopy.upcomingNotice,
              dayPickerLabel: scheduleCopy.dayPickerLabel,
            }}
          />
        )}

        {/* Anchors for /horarios#slug (only modalities with published slots). */}
        {modalityBlocks.length > 0 ? (
          <div className="mt-16 space-y-10">
            {modalityBlocks.map(({ modality, byDay: groups }) => (
              <section
                key={modality.id}
                id={modality.slug}
                className="scroll-mt-24 border border-line bg-panel p-5"
              >
                <h2 className="font-display text-3xl tracking-wide">{modality.name}</h2>
                <div className="mt-4 space-y-4">
                  {groups.map((g) => (
                    <div key={g.day}>
                      <h3 className="text-xs font-semibold uppercase tracking-widest text-muted">
                        {weekdayLabel(g.day, locale)}
                      </h3>
                      <ul className="mt-2 space-y-1">
                        {g.items.map((s) => (
                          <li key={s.id} className="text-sm text-cream/85">
                            {s.startTime}–{s.endTime}
                            {s.level ? ` · ${s.level}` : ""}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
