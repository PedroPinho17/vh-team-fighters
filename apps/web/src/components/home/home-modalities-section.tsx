import { Clock } from "lucide-react";
import Link from "next/link";
import { BrandCover } from "@/components/brand-cover";
import type { PublicLocale } from "@/lib/locale";
import { t, weekdayShortLabel } from "@/lib/i18n";
import { modalityScheduleSummary, type ScheduleSlot } from "@/lib/schedule-week";
import type { Modality } from "@/lib/site-content";
import { mediaUrl } from "@/lib/utils";

type Props = {
  locale: PublicLocale;
  modalities: Modality[];
  /** Total published modalities (for «Ver as N modalidades»). */
  totalCount: number;
  slots: ScheduleSlot[];
  clubName?: string | null;
};

export function HomeModalitiesSection({
  locale,
  modalities,
  totalCount,
  slots,
  clubName,
}: Props) {
  const copy = t(locale);
  const seeAll = copy.home.modalitiesAllCount.replace(
    "{count}",
    String(Math.max(totalCount, modalities.length)),
  );

  return (
    <section className="border-b border-line bg-panel text-cream">
      <div className="mx-auto max-w-[1200px] px-6 py-16 md:py-24">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-5xl tracking-wide md:text-6xl">
              {copy.home.modalities}
            </h2>
            <p className="mt-3 max-w-2xl text-muted">{copy.modalities.intro}</p>
          </div>
          <Link
            href="/modalidades"
            className="inline-flex min-h-11 items-center text-sm uppercase tracking-widest text-accent-bright hover:text-cream"
          >
            {seeAll}
          </Link>
        </div>
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {modalities.map((m) => {
            const image = mediaUrl(m.imageUrl);
            const schedule = modalityScheduleSummary(slots, m, (d) =>
              weekdayShortLabel(d, locale),
            );
            return (
              <article
                key={m.id}
                className="flex flex-col overflow-hidden rounded-xl border border-line bg-ink"
              >
                <div className="relative aspect-video bg-panel-2">
                  {image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={image}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <BrandCover clubName={clubName} subtitle={m.name} />
                  )}
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <h3 className="font-display text-3xl tracking-wide">{m.name}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-muted">
                    {m.shortDescription || m.description}
                  </p>
                  {schedule ? (
                    <p className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm text-cream/85">
                      <Clock className="h-4 w-4 shrink-0 text-accent-bright" aria-hidden />
                      <span>{schedule}</span>
                    </p>
                  ) : null}
                  <Link
                    href={`/horarios#${encodeURIComponent(m.slug || m.name)}`}
                    className="mt-auto inline-flex min-h-11 items-center self-start pt-2 text-xs font-semibold uppercase tracking-widest text-accent-bright hover:text-cream"
                  >
                    {copy.modalities.scheduleLink}
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
