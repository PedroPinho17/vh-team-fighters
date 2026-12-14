import { MediaImage } from "@/components/ui/media-image";
import { BrandCover } from "@/components/brand-cover";
import type { PublicLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type HistoryTimelineMilestone = {
  id: string;
  year: number;
  title: string;
  body: string;
  /** Resolved public media URL (server), not a raw storage key. */
  imageUrl?: string | null;
};

type Props = {
  locale: PublicLocale;
  milestones: HistoryTimelineMilestone[];
  /** Section heading (already localized). */
  heading: string;
  clubName?: string | null;
};

function groupByYear(milestones: HistoryTimelineMilestone[]) {
  const map = new Map<number, HistoryTimelineMilestone[]>();
  for (const m of milestones) {
    const list = map.get(m.year) ?? [];
    list.push(m);
    map.set(m.year, list);
  }
  return [...map.entries()].sort((a, b) => a[0] - b[0]);
}

function MilestoneCard({
  milestone,
  clubName,
}: {
  milestone: HistoryTimelineMilestone;
  clubName?: string | null;
}) {
  return (
    <article
      className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-line bg-panel sm:flex-row"
      data-testid={`history-milestone-${milestone.id}`}
    >
      <div className="relative aspect-[4/3] w-full shrink-0 bg-panel-2 sm:aspect-auto sm:w-48 md:w-56">
        {milestone.imageUrl ? (
          <MediaImage
            src={milestone.imageUrl}
            alt=""
            fill
            sizes="(min-width: 768px) 224px, (min-width: 640px) 192px, 100vw"
            className="object-cover"
            data-testid={`history-milestone-image-${milestone.id}`}
          />
        ) : (
          <BrandCover clubName={clubName} subtitle={String(milestone.year)} />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-center p-5 md:p-6">
        <h3 className="text-lg font-semibold text-cream md:text-xl">{milestone.title}</h3>
        {milestone.body ? (
          <p className="mt-2 text-sm leading-relaxed text-cream/80 md:text-base">{milestone.body}</p>
        ) : null}
      </div>
    </article>
  );
}

/** Always-open timeline: left rail, year anchors, same-year cards side by side. */
export function HistoryTimeline({ locale, milestones, heading, clubName }: Props) {
  const copy = t(locale).history;
  const groups = groupByYear(milestones);
  if (!groups.length) return null;

  return (
    <section className="mt-16" data-testid="history-timeline">
      <h2 className="font-display text-4xl tracking-wide md:text-5xl">{heading}</h2>

      <nav className="mt-6" aria-label={copy.yearNavLabel}>
        <ul className="flex flex-wrap gap-2">
          {groups.map(([year]) => (
            <li key={year}>
              <a
                href={`#y${year}`}
                className="inline-flex h-10 min-h-11 items-center rounded-full border border-line px-4 text-sm text-cream/85 transition hover:border-accent hover:text-cream sm:pointer-fine:min-h-10"
              >
                {year}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <ol className="relative mt-10 space-y-10 pl-2">
        <span
          aria-hidden
          className="pointer-events-none absolute bottom-2 left-[0.6875rem] top-2 w-px bg-accent/60"
        />

        {groups.map(([year, items]) => (
          <li key={year} id={`y${year}`} className="relative scroll-mt-28 pl-10">
            <span
              aria-hidden
              className="absolute left-3 top-3 z-10 h-3 w-3 -translate-x-1/2 rounded-full bg-accent ring-4 ring-ink"
            />
            <p className="font-display text-5xl leading-none tracking-wide text-accent-bright md:text-[3.5rem]">
              {year}
            </p>
            <div
              className={cn(
                "mt-4 gap-4",
                items.length > 1 ? "grid md:grid-cols-2" : "grid grid-cols-1",
              )}
            >
              {items.map((m) => (
                <MilestoneCard key={m.id} milestone={m} clubName={clubName} />
              ))}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
