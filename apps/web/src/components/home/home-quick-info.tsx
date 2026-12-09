import Link from "next/link";
import type { ReactNode } from "react";
import type { PublicLocale } from "@/lib/locale";
import { t, weekdayLabel } from "@/lib/i18n";
import { mapsSearchUrl } from "@/lib/maps";
import { getFormat } from "@/lib/format";
import {
  formatSlotModalities,
  relativeDayLabel,
  type ScheduleSlot,
  type WeekDayCode,
} from "@/lib/schedule-week";

type Props = {
  locale: PublicLocale;
  /** Today in Europe/Lisbon, computed once on the server. */
  today: WeekDayCode;
  nextSlot: ScheduleSlot | null;
  address: string | null;
  phone: string | null;
  waDigits: string | null;
  trialLabel: string;
};

/** Secondary links: 44 px tall everywhere, so every third line has the same height. */
const SECONDARY_LINK =
  "inline-flex min-h-11 items-center text-accent-bright underline-offset-4 transition hover:text-cream hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60";

/**
 * One column of the strip: label, value on the line below, secondary line (always
 * reserved at 44 px so columns line up even when a cell has no link).
 */
function InfoColumn({
  label,
  children,
  secondary,
}: {
  label: string;
  children: ReactNode;
  secondary?: ReactNode;
}) {
  return (
    <div className="min-w-0 text-sm lg:flex-1" data-testid="quick-info-column">
      <p className="text-xs uppercase tracking-widest text-muted">{label}</p>
      <div className="mt-1 font-semibold leading-snug break-words">{children}</div>
      <div className="flex min-h-11 items-center">{secondary ?? null}</div>
    </div>
  );
}

export function HomeQuickInfo({ locale, today, nextSlot, address, phone, waDigits, trialLabel }: Props) {
  const copy = t(locale);
  const { formatList } = getFormat(locale);
  const relative = nextSlot ? relativeDayLabel(nextSlot.day, today) : null;
  const dayLabel =
    nextSlot && relative === "today"
      ? copy.home.today
      : nextSlot && relative === "tomorrow"
        ? copy.home.tomorrow
        : nextSlot
          ? weekdayLabel(nextSlot.day, locale)
          : "";

  return (
    <div className="border-b border-line bg-panel text-cream">
      <div className="mx-auto grid max-w-6xl gap-x-8 gap-y-6 px-5 py-6 sm:grid-cols-2 lg:flex lg:items-start lg:gap-10">
        {nextSlot && (
          <InfoColumn
            label={`${dayLabel} · ${copy.home.nextTraining}`}
            secondary={
              <span className="text-cream/80">
                {formatSlotModalities(nextSlot, formatList)}
              </span>
            }
          >
            {relative !== "weekday" && `${weekdayLabel(nextSlot.day, locale)} `}
            {nextSlot.startTime}–{nextSlot.endTime}
          </InfoColumn>
        )}
        {address && (
          <InfoColumn
            label={copy.contact.address}
            secondary={
              <a
                href={mapsSearchUrl(address)}
                target="_blank"
                rel="noopener noreferrer"
                className={SECONDARY_LINK}
              >
                {copy.howToGet}
              </a>
            }
          >
            {address}
          </InfoColumn>
        )}
        {(phone || waDigits) && (
          <InfoColumn
            label={copy.contact.phone}
            secondary={
              phone && waDigits ? (
                <a
                  href={`https://wa.me/${waDigits}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={SECONDARY_LINK}
                >
                  {copy.home.whatsapp}
                </a>
              ) : undefined
            }
          >
            {phone ? (
              <a href={`tel:${phone.replace(/\s/g, "")}`} className="hover:text-accent-bright">
                {phone}
              </a>
            ) : (
              // Only WhatsApp is known: it becomes the value, not a floating extra link.
              <a
                href={`https://wa.me/${waDigits}`}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-accent-bright"
              >
                {copy.home.whatsapp}
              </a>
            )}
          </InfoColumn>
        )}
        <div className="sm:col-span-2 lg:shrink-0 lg:self-center">
          <Link
            href="/contactos"
            className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-accent px-6 py-2 text-sm font-semibold text-white transition hover:bg-accent-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 sm:w-auto"
          >
            {trialLabel}
          </Link>
        </div>
      </div>
    </div>
  );
}
