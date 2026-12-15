import { MessageCircle } from "lucide-react";
import { MediaImage } from "@/components/ui/media-image";
import {
  associationCountdownText,
  associationEventDateBox,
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

/** Id of the card, for links to the featured event (the top bar falls back to it). */
export const ASSOCIATION_FEATURED_ANCHOR = "proximo-evento";

/**
 * Hero replacement when an association event falls in the next days (SiteSettings window).
 * Poster alone on the left (nothing over it); countdown, category, title, date and actions
 * on the right. Weekday and month always come from `eventDate`.
 */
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
  // «Segunda-feira», not «Segunda-Feira» (CSS capitalize would raise every word).
  const weekdayRaw = formatAssociationWeekday(eventDate, locale);
  const weekday = weekdayRaw.charAt(0).toLocaleUpperCase(locale) + weekdayRaw.slice(1);
  const badge = associationCountdownText(daysLeft, copy);
  const eyebrow = categoryLabel || copy.nextEventEyebrow;

  return (
    <article
      id={ASSOCIATION_FEATURED_ANCHOR}
      className="relative scroll-mt-28 overflow-hidden rounded-2xl border border-accent/70 bg-panel shadow-[0_0_48px_rgba(217,31,38,0.28)]"
      data-testid="association-featured-event"
      data-state={state}
    >
      <div className="grid h-full md:grid-cols-[44fr_56fr]">
        {/* The poster fills the whole column (as tall as the text beside it), 12px inside. */}
        <div className="relative flex min-h-[360px] items-center justify-center bg-[#120A0C]">
          {imageUrl ? (
            <div className="absolute inset-3">
              <MediaImage
                src={imageUrl}
                alt={title}
                fill
                sizes="(min-width: 768px) 480px, 100vw"
                className="rounded-[6px] object-contain"
                data-testid="association-featured-poster"
              />
            </div>
          ) : (
            <div className="flex min-h-[240px] items-center justify-center p-4 text-center font-display text-3xl text-cream/40">
              {title}
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-col justify-center gap-4 p-5 md:p-7">
          <div className="flex flex-col items-start gap-2">
            {badge ? (
              <span
                className="inline-flex items-center gap-1.5 rounded-full bg-[#D91F26] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white"
                data-testid="association-featured-badge"
              >
                <span
                  aria-hidden
                  className="h-1.5 w-1.5 animate-pulse rounded-full bg-white motion-reduce:animate-none"
                />
                {badge}
              </span>
            ) : null}
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent-bright">
              {eyebrow}
            </p>
          </div>
          {/* Whole words only: a long title shrinks instead of breaking «SARRABU-LHO». */}
          <h2 className="hyphens-manual break-normal font-display text-[clamp(28px,2.6vw,38px)] leading-[1.05] tracking-wide text-cream [overflow-wrap:normal]">
            {title}
          </h2>

          <div className="flex items-center gap-3">
            <div
              className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-md bg-[#D91F26]"
              data-testid="association-featured-datebox"
            >
              <span className="font-display text-2xl leading-none text-white">{box.day}</span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-white/90">
                {box.month}
              </span>
            </div>
            <div className="min-w-0 text-sm">
              <p className="font-semibold text-cream">{weekday}</p>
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
                className="inline-flex h-[50px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-md bg-[#25D366] px-5 text-sm font-semibold text-[#0B2414] transition hover:brightness-110"
                data-testid="association-featured-whatsapp"
              >
                <MessageCircle className="h-4 w-4 shrink-0" aria-hidden />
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
