import Image from "next/image";
import Link from "next/link";
import { normalizeHeroImagePosition } from "@vh/shared";
import { BrandCover } from "@/components/brand-cover";
import type { PublicLocale } from "@/lib/locale";
import { t, weekdayLabel, weekdayShortLabel } from "@/lib/i18n";
import {
  formatSlotModalities,
  formatTrainingDayRange,
  relativeDayLabel,
  trainingDaysFromSlots,
  type ScheduleSlot,
  type WeekDayCode,
} from "@/lib/schedule-week";
import { getFormat } from "@/lib/format";
import { cn, isConfiguredMediaUrl } from "@/lib/utils";
import type { HomeData } from "./types";

export type HomeHeroStats = {
  modalityCount: number;
  foundedYear: number | null;
  trainingDaysLabel: string;
};

type Props = {
  locale: PublicLocale;
  home: HomeData | null;
  heroImage: string | null;
  clubName?: string | null;
  footerSlogan?: string | null;
  stats: HomeHeroStats;
  today: WeekDayCode;
  nextSlot: ScheduleSlot | null;
};

function crestAlt(locale: PublicLocale, clubName?: string | null): string {
  const name = clubName?.trim() || "VH Team Fighters";
  return t(locale).home.heroCrestAlt.replace("{clubName}", name);
}

function NextTrainingCard({
  locale,
  today,
  nextSlot,
}: {
  locale: PublicLocale;
  today: WeekDayCode;
  nextSlot: ScheduleSlot;
}) {
  const copy = t(locale);
  const { formatList } = getFormat(locale);
  const relative = relativeDayLabel(nextSlot.day, today);
  const dayLabel =
    relative === "today"
      ? copy.home.today
      : relative === "tomorrow"
        ? copy.home.tomorrow
        : weekdayLabel(nextSlot.day, locale);
  const label =
    relative === "today"
      ? copy.home.nextTrainingToday
      : `${dayLabel} · ${copy.home.nextTraining}`;

  return (
    <div
      className="absolute bottom-4 left-4 right-4 z-10 max-w-sm rounded-xl border border-line-strong bg-ink/95 p-4 shadow-xl shadow-black/50 backdrop-blur-md sm:right-auto"
      data-testid="home-hero-next-training"
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-bright">
        {label}
      </p>
      <p className="mt-1 font-display text-2xl tracking-wide text-cream">
        {nextSlot.startTime}–{nextSlot.endTime}
      </p>
      <p className="mt-1 text-sm text-cream/80">{formatSlotModalities(nextSlot, formatList)}</p>
    </div>
  );
}

function HeroStats({ locale, stats }: { locale: PublicLocale; stats: HomeHeroStats }) {
  const copy = t(locale);

  const items: Array<{ key: string; value: string; label: string } | null> = [
    stats.modalityCount > 0
      ? {
          key: "modalities",
          value: String(stats.modalityCount),
          label: copy.home.modalitiesStat,
        }
      : null,
    stats.foundedYear
      ? { key: "founded", value: String(stats.foundedYear), label: copy.home.foundedStat }
      : null,
    stats.trainingDaysLabel
      ? {
          key: "days",
          value: stats.trainingDaysLabel,
          label: copy.home.trainingDaysStat,
        }
      : null,
  ];
  const visible = items.filter(Boolean) as Array<{ key: string; value: string; label: string }>;
  if (!visible.length) return null;

  return (
    <dl
      className="mt-10 grid gap-4 border-t border-line pt-6 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-line"
      data-testid="home-hero-stats"
    >
      {visible.map((item) => (
        <div key={item.key} className="min-w-0 sm:px-5 first:sm:pl-0 last:sm:pr-0">
          <dt className="sr-only">{item.label}</dt>
          <dd className="font-display text-3xl tracking-wide text-cream sm:text-4xl">{item.value}</dd>
          <p className="mt-1 text-xs uppercase tracking-[0.12em] text-muted">{item.label}</p>
        </div>
      ))}
    </dl>
  );
}

export function buildHomeHeroStats(
  locale: PublicLocale,
  opts: {
    modalityCount: number;
    foundedYear: number | null | undefined;
    slots: ScheduleSlot[];
  },
): HomeHeroStats {
  const days = trainingDaysFromSlots(opts.slots);
  return {
    modalityCount: opts.modalityCount,
    foundedYear: opts.foundedYear ?? null,
    trainingDaysLabel: formatTrainingDayRange(days, (d) => weekdayShortLabel(d, locale)),
  };
}

export function HomeHero({
  locale,
  home,
  heroImage,
  clubName,
  footerSlogan,
  stats,
  today,
  nextSlot,
}: Props) {
  const copy = t(locale);
  const brand = clubName?.trim() || "VH Team Fighters";
  const position = normalizeHeroImagePosition(home?.heroImagePosition);
  const alt = heroImage ? (home?.heroTitle ?? brand) : crestAlt(locale, clubName);

  return (
    <section
      className="relative overflow-hidden border-b border-line bg-ink"
      data-testid="home-hero"
    >
      <div className="relative mx-auto grid max-w-[1200px] gap-10 px-6 pb-16 pt-28 md:grid-cols-2 md:items-center md:gap-12 md:pb-20 md:pt-32">
        <div className="order-2 min-w-0 md:order-1" data-testid="home-hero-copy">
          <h1 className="animate-rise break-words font-display text-[3.5rem] leading-[0.9] tracking-wide text-cream sm:text-7xl md:text-8xl lg:text-[7rem]">
            {home?.heroTitle ?? brand}
          </h1>
          <p className="animate-rise-delay mt-5 max-w-xl text-base leading-relaxed text-cream/80 md:text-lg">
            {home?.heroSubtitle ?? footerSlogan ?? copy.home.subtitle}
          </p>
          <div className="animate-rise-delay mt-8 flex flex-wrap gap-3">
            <Link
              href={home?.ctaPrimaryHref ?? "/contactos"}
              className="inline-flex min-h-12 items-center rounded-md bg-accent px-6 font-semibold text-white transition hover:bg-accent-strong"
            >
              {home?.ctaPrimaryLabel ?? copy.cta.enroll}
            </Link>
            {home?.ctaSecondaryHref ? (
              <Link
                href={home.ctaSecondaryHref}
                className="inline-flex min-h-12 items-center rounded-md border border-line-strong px-6 font-semibold text-cream transition hover:border-accent hover:text-accent-bright"
              >
                {home.ctaSecondaryLabel ?? copy.cta.learnMore}
              </Link>
            ) : null}
          </div>
          <HeroStats locale={locale} stats={stats} />
        </div>

        <div
          className="relative order-1 w-full md:order-2"
          data-testid="home-hero-media"
        >
          <div
            className={cn(
              "relative aspect-[4/5] overflow-hidden rounded-2xl border border-line bg-panel sm:aspect-[5/6] md:min-h-[520px] md:aspect-auto",
            )}
          >
            {heroImage ? (
              <Image
                src={heroImage}
                alt={alt}
                fill
                priority
                sizes="(max-width: 768px) 100vw, 560px"
                unoptimized={!isConfiguredMediaUrl(heroImage)}
                className="object-cover"
                style={{ objectPosition: position }}
              />
            ) : (
              <BrandCover clubName={brand} subtitle={copy.home.brandCoverClub} />
            )}
            {nextSlot ? (
              <NextTrainingCard locale={locale} today={today} nextSlot={nextSlot} />
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
