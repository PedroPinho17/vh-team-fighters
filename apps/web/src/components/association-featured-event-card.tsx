import { MediaImage } from "@/components/ui/media-image";
import {
  associationEventDateBox,
  fillAssociationCopy,
  formatAssociationWeekday,
  type AssociationEventState,
} from "@/lib/association-public";
import type { PublicLocale } from "@/lib/locale";
import { AssociationAddToCalendarButton } from "@/components/association-add-to-calendar-button";

export type AssociationFeaturedEventCardCopy = {
  nextEventEyebrow: string;
  badgeToday: string;
  badgeTomorrow: string;
  badgeSoon: string;
  reserveWhatsapp: string;
  addToCalendar: string;
};

type Props = {
  locale: PublicLocale;
  postId: string;
  title: string;
  categoryLabel: string | null;
  description?: string | null;
  imageUrl: string | null;
  eventDate: string;
  eventTimeLabel?: string | null;
  state: AssociationEventState;
  daysLeft: number;
  location?: string | null;
  whatsappHref: string | null;
  copy: AssociationFeaturedEventCardCopy;
};

function badgeText(
  state: AssociationEventState,
  daysLeft: number,
  copy: AssociationFeaturedEventCardCopy,
): string {
  if (state === "today") return copy.badgeToday;
  if (state === "tomorrow") return copy.badgeTomorrow;
  // Never show "NaN dias": without a valid count there is no badge text.
  if (!Number.isFinite(daysLeft)) return "";
  return fillAssociationCopy(copy.badgeSoon, { n: daysLeft });
}

/** Hero replacement when an association event falls in the next 7 Lisbon days. */
export function AssociationFeaturedEventCard({
  locale,
  postId,
  title,
  categoryLabel,
  description,
  imageUrl,
  eventDate,
  eventTimeLabel,
  state,
  daysLeft,
  location,
  whatsappHref,
  copy,
}: Props) {
  const box = associationEventDateBox(eventDate, locale);
  const weekday = formatAssociationWeekday(eventDate, locale);
  const badge = badgeText(state, daysLeft, copy);
  const eyebrow = categoryLabel
    ? `${copy.nextEventEyebrow} · ${categoryLabel}`
    : copy.nextEventEyebrow;

  return (
    <article
      className="relative overflow-hidden rounded-2xl border border-accent/70 bg-panel shadow-[0_0_48px_rgba(217,31,38,0.28)]"
      data-testid="association-featured-event"
      data-state={state}
    >
      <div className="grid h-full md:grid-cols-2">
        <div className="relative min-h-[240px] bg-ink/80 p-4 md:min-h-[320px]">
          {imageUrl ? (
            <div className="absolute inset-4">
              <MediaImage
                src={imageUrl}
                alt={title}
                fill
                sizes="(min-width: 768px) 560px, 100vw"
                className="object-contain"
                data-testid="association-featured-poster"
              />
            </div>
          ) : (
            <div className="flex h-full items-center justify-center font-display text-3xl text-cream/40">
              {title}
            </div>
          )}
          {badge ? (
            <span
              className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-accent px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white"
              data-testid="association-featured-badge"
            >
              <span
                aria-hidden
                className="h-1.5 w-1.5 animate-pulse rounded-full bg-white motion-reduce:animate-none"
              />
              {badge}
            </span>
          ) : null}
        </div>

        <div className="flex flex-col justify-center gap-4 p-5 md:p-7">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent-bright">
            {eyebrow}
          </p>
          <h2 className="font-display text-4xl tracking-wide text-cream md:text-5xl">{title}</h2>

          <div className="flex items-center gap-3">
            <div
              className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-md border border-line bg-ink"
              data-testid="association-featured-datebox"
            >
              <span className="font-display text-2xl leading-none text-cream">{box.day}</span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-accent-bright">
                {box.month}
              </span>
            </div>
            <div className="min-w-0 text-sm">
              <p className="font-semibold capitalize text-cream">{weekday}</p>
              {eventTimeLabel ? (
                <p className="mt-0.5 text-muted" data-testid="association-featured-time">
                  {eventTimeLabel}
                </p>
              ) : null}
            </div>
          </div>

          {description ? (
            <p className="text-sm leading-relaxed text-cream/75">{description}</p>
          ) : null}

          <div className="mt-1 flex flex-col gap-3">
            {whatsappHref ? (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-[#25D366] px-5 text-sm font-semibold text-white transition hover:brightness-110"
                data-testid="association-featured-whatsapp"
              >
                {copy.reserveWhatsapp}
              </a>
            ) : null}
            <AssociationAddToCalendarButton
              label={copy.addToCalendar}
              id={postId}
              title={title}
              description={description}
              location={location}
              eventDate={eventDate}
              eventTimeLabel={eventTimeLabel}
            />
          </div>
        </div>
      </div>
    </article>
  );
}
