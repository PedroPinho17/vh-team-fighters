import Link from "next/link";
import { MediaImage } from "@/components/ui/media-image";
import { mediaUrl } from "@/lib/utils";

export type PublicEvent = {
  id: string;
  title: string;
  date: string;
  location?: string | null;
  description?: string | null;
  imageKey?: string | null;
  result?: string | null;
};

type Props = {
  event: PublicEvent;
  formatDate: (value: string) => string;
  resultTemplate: string;
};

/**
 * One event in the public list (/eventos, the Novidades «Eventos» tab): date block, text and,
 * when the event has a poster, a square thumbnail. The description is cut at 3 lines here;
 * the detail page shows all of it. The whole card is one link to the detail page.
 *
 * On narrow screens the thumbnail goes under the text, so date, text and poster keep a
 * readable width at 360px; from `sm` it sits to the right of the text.
 */
export function EventCard({ event, formatDate, resultTemplate }: Props) {
  const day = event.date.slice(8, 10);
  const monthLabel = formatDate(event.date);
  const poster = mediaUrl(event.imageKey);
  return (
    <Link
      href={`/eventos/${event.id}`}
      className="flex gap-4 rounded-xl border border-line bg-panel p-4 transition hover:border-accent sm:gap-6 sm:p-5"
      data-testid="event-card"
    >
      <div className="flex h-16 w-14 shrink-0 flex-col items-center justify-center rounded-md border border-line bg-ink">
        <span className="font-display text-3xl leading-none text-cream">{day}</span>
        <span className="mt-0.5 text-[10px] uppercase tracking-widest text-accent-bright">
          {monthLabel.split(" ").slice(1, 2).join(" ") || monthLabel}
        </span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:gap-6">
        <div className="min-w-0 flex-1">
          {event.location ? (
            <p className="text-xs uppercase tracking-widest text-muted">{event.location}</p>
          ) : null}
          <h2 className="mt-1 font-display text-2xl tracking-wide text-cream sm:text-3xl">
            {event.title}
          </h2>
          {event.description ? (
            <p className="mt-2 line-clamp-3 text-sm text-cream/75" data-testid="event-card-description">
              {event.description}
            </p>
          ) : null}
          {event.result?.trim() ? (
            <p className="mt-3 inline-flex rounded-sm bg-accent-soft px-2 py-1 text-xs font-semibold uppercase tracking-widest text-accent-bright">
              {resultTemplate.replace("{result}", event.result.trim())}
            </p>
          ) : null}
        </div>
        {poster ? (
          <div
            className="relative h-24 w-24 shrink-0 overflow-hidden rounded-md border border-line bg-panel-2 sm:h-32 sm:w-32"
            data-testid="event-card-poster"
          >
            <MediaImage src={poster} alt="" fill sizes="(min-width: 640px) 128px, 96px" className="object-cover" />
          </div>
        ) : null}
      </div>
    </Link>
  );
}
