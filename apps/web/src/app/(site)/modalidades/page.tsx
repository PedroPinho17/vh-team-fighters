import Link from "next/link";
import type { Metadata } from "next";
import { getSiteContent } from "@/lib/site-content";
import { mediaUrl } from "@/lib/utils";
import { getRequestLocale } from "@/lib/locale-server";
import { t, weekdayLabel } from "@/lib/i18n";
import { publicGet } from "@/lib/api";
import type { PublicPerson } from "@/lib/people-public";
import {
  groupSlotsByDay,
  slotsForModality,
  type ScheduleSlot,
} from "@/lib/schedule-week";

export async function generateMetadata(): Promise<Metadata> {
  const copy = t(await getRequestLocale()).modalities;
  return { title: copy.title, description: copy.metaDescription };
}

export default async function ModalidadesPage() {
  const locale = await getRequestLocale();
  const copy = t(locale).modalities;
  const [content, coaches, slots] = await Promise.all([
    getSiteContent(),
    publicGet<PublicPerson[]>("/api/public/people?role=COACH").catch(
      () => [] as PublicPerson[],
    ),
    publicGet<ScheduleSlot[]>("/api/public/schedule").catch(() => [] as ScheduleSlot[]),
  ]);
  const modalities = content.modalities.filter((m) => m.published !== false);

  return (
    <div className="bg-ink text-cream">
      <div className="mx-auto max-w-6xl px-5 pb-20 pt-10 md:pt-14">
        <h1 className="font-display text-6xl tracking-wide">{copy.title}</h1>
        <p className="mt-3 max-w-2xl text-cream/85">{copy.intro}</p>

        {modalities.length === 0 ? (
          <p className="mt-12 border border-line bg-panel p-6 text-muted">{copy.empty}</p>
        ) : (
          <ul className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {modalities.map((m) => {
              const image = mediaUrl(m.imageUrl);
              const modalityCoaches = coaches.filter((p) =>
                p.modalities?.some((mod) => mod.id === m.id || mod.slug === m.slug),
              );
              const modalitySlots = slotsForModality(slots, m);
              const byDay = groupSlotsByDay(modalitySlots);
              const scheduleHref =
                modalitySlots.length && m.slug ? `/horarios#${encodeURIComponent(m.slug)}` : "/horarios#top";
              return (
                <li
                  key={m.id}
                  id={m.slug || undefined}
                  className="flex scroll-mt-24 flex-col border border-line bg-panel"
                >
                  <div className="aspect-[16/10] bg-ink">
                    {image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={image} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs uppercase tracking-widest text-muted">
                        {m.name}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <h2 className="font-display text-3xl tracking-wide">{m.name}</h2>
                    {m.shortDescription && (
                      <p className="mt-2 text-sm text-cream/80">{m.shortDescription}</p>
                    )}
                    {modalityCoaches.length > 0 ? (
                      <div className="mt-4" data-testid="modality-coaches">
                        <h3 className="text-xs font-semibold uppercase tracking-widest text-muted">
                          {copy.coachesHeading}
                        </h3>
                        <ul className="mt-2 space-y-1">
                          {modalityCoaches.map((c) => (
                            <li key={c.id} className="text-sm text-cream/85">
                              {c.name}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                    {byDay.length > 0 ? (
                      <div className="mt-4" data-testid="modality-schedule">
                        <h3 className="text-xs font-semibold uppercase tracking-widest text-muted">
                          {copy.scheduleHeading}
                        </h3>
                        <ul className="mt-2 space-y-2">
                          {byDay.map((g) => (
                            <li key={g.day}>
                              <p className="text-xs uppercase tracking-wider text-muted">
                                {weekdayLabel(g.day, locale)}
                              </p>
                              <ul className="mt-1 space-y-0.5">
                                {g.items.map((s) => (
                                  <li key={s.id} className="text-sm text-cream/85">
                                    {s.startTime}–{s.endTime}
                                    {s.level ? ` · ${s.level}` : ""}
                                  </li>
                                ))}
                              </ul>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                    <Link
                      href={scheduleHref}
                      className="mt-auto inline-flex min-h-11 items-center self-start pt-2 text-xs font-semibold uppercase tracking-widest text-accent-bright hover:text-cream"
                    >
                      {copy.scheduleLink}
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
