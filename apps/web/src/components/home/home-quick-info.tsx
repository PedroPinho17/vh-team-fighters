import Link from "next/link";
import type { PublicLocale } from "@/lib/locale";
import { t, weekdayLabel } from "@/lib/i18n";
import { mapsSearchUrl } from "@/lib/maps";
import { relativeDayLabel, type ScheduleSlot, type WeekDayCode } from "@/lib/schedule-week";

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

export function HomeQuickInfo({ locale, today, nextSlot, address, phone, waDigits, trialLabel }: Props) {
  const copy = t(locale);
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
      <div className="mx-auto grid max-w-6xl gap-4 px-5 py-5 sm:grid-cols-2 lg:grid-cols-4 lg:items-center">
        {nextSlot && (
          <div className="text-sm">
            <p className="text-xs uppercase tracking-widest text-muted">
              {dayLabel} · {copy.home.nextTraining}
            </p>
            <p className="mt-1 font-semibold">
              {relative !== "weekday" && `${weekdayLabel(nextSlot.day, locale)} `}
              {nextSlot.startTime}–{nextSlot.endTime}
            </p>
            <p className="text-cream/80">{nextSlot.modality}</p>
          </div>
        )}
        {address && (
          <div className="text-sm">
            <p className="text-xs uppercase tracking-widest text-muted">{copy.contact.address}</p>
            <p className="mt-1 font-semibold">{address}</p>
            <a
              href={mapsSearchUrl(address)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center text-accent-bright hover:text-cream"
            >
              {copy.howToGet}
            </a>
          </div>
        )}
        {(phone || waDigits) && (
          <div className="text-sm">
            <p className="text-xs uppercase tracking-widest text-muted">{copy.contact.phone}</p>
            <div className="mt-1 flex flex-wrap gap-3 font-semibold">
              {phone && <a href={`tel:${phone.replace(/\s/g, "")}`}>{phone}</a>}
              {waDigits && (
                <a
                  href={`https://wa.me/${waDigits}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center text-accent-bright"
                >
                  {copy.home.whatsapp}
                </a>
              )}
            </div>
          </div>
        )}
        <div className="sm:col-span-2 lg:col-span-1 lg:justify-self-end">
          <Link
            href="/contactos"
            className="inline-flex h-11 w-full items-center justify-center rounded-md bg-accent px-5 text-sm font-semibold text-white transition hover:bg-accent-strong lg:w-auto"
          >
            {trialLabel}
          </Link>
        </div>
      </div>
    </div>
  );
}
