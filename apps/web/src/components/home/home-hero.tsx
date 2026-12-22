import Image from "next/image";
import Link from "next/link";
import { isSafeHref, normalizeHeroImageMode, normalizeHeroImagePosition, getBrandConfig } from "@vh/shared";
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

/**
 * `sizes` for the hero image, matched to the box it really fills (px-6 = 24px each side):
 * - FEATURE: under md the box is max-w-md (448px), so `100vw - 48px` up to a 496px screen;
 *   from md up it is the right grid column, never wider than 480px.
 * - BACKGROUND: full width minus the padding under md; the right column from md up.
 * A 412px phone at DPR 1.75 then asks for the 640w variant, not the 750w one `100vw` picked.
 */
export const HERO_FEATURE_SIZES =
  "(max-width: 495px) calc(100vw - 48px), (max-width: 767px) 448px, 480px";
export const HERO_BACKGROUND_SIZES = "(max-width: 767px) calc(100vw - 48px), 560px";
/** Same as the Next.js default, written out so a config change cannot raise it silently. */
export const HERO_IMAGE_QUALITY = 75;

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
  const name = clubName?.trim() || getBrandConfig().clubName;
  return t(locale).home.heroCrestAlt.replace("{clubName}", name);
}

function NextTrainingCard({
  locale,
  today,
  nextSlot,
  className,
}: {
  locale: PublicLocale;
  today: WeekDayCode;
  nextSlot: ScheduleSlot;
  className?: string;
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
      className={cn(
        "rounded-xl border border-line-strong bg-panel p-4",
        className,
      )}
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

function HeroStats({
  locale,
  stats,
  nextSlot,
  today,
}: {
  locale: PublicLocale;
  stats: HomeHeroStats;
  nextSlot: ScheduleSlot | null;
  today: WeekDayCode;
}) {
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
  if (!visible.length && !nextSlot) return null;

  // The layout depends only on the width of the hero column (container query), never on
  // the length of the labels: the card sits beside the stats when the column is wide enough
  // and below them otherwise, in every language. Labels may wrap; values never do.
  return (
    <div className="@container mt-10 border-t border-line pt-6" data-testid="home-hero-stats">
      <div
        className="flex flex-col gap-5 @[38rem]:flex-row @[38rem]:items-center"
        data-testid="home-hero-stats-row"
      >
        {visible.length ? (
          <div
            className="flex flex-wrap items-start gap-x-4 gap-y-4 @[38rem]:flex-nowrap"
            data-testid="home-hero-stat-list"
          >
            {visible.map((item, index) => {
              const last = index === visible.length - 1;
              return (
                <div
                  key={item.key}
                  className={cn(
                    "min-w-min",
                    !last && "border-r border-line pr-4",
                    last && nextSlot && "@[38rem]:border-r @[38rem]:border-line @[38rem]:pr-4",
                  )}
                >
                  <p className="whitespace-nowrap font-display text-3xl tracking-wide text-cream sm:text-4xl">
                    {item.value}
                  </p>
                  <p className="mt-1 text-xs uppercase tracking-[0.12em] text-muted">{item.label}</p>
                </div>
              );
            })}
          </div>
        ) : null}
        {nextSlot ? (
          <NextTrainingCard
            locale={locale}
            today={today}
            nextSlot={nextSlot}
            className="w-full max-w-[300px] @[38rem]:min-w-[200px] @[38rem]:flex-[1_1_220px]"
          />
        ) : null}
      </div>
    </div>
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
  const brand = clubName?.trim() || getBrandConfig().clubName;
  const position = normalizeHeroImagePosition(home?.heroImagePosition);
  const mode = normalizeHeroImageMode(home?.heroImageMode);
  const isFeature = mode === "FEATURE";
  const alt = heroImage ? (home?.heroTitle ?? brand) : crestAlt(locale, clubName);

  return (
    <section
      className="relative overflow-hidden border-b border-line bg-ink"
      data-testid="home-hero"
      data-hero-mode={mode}
    >
      <div className="relative mx-auto grid max-w-[1200px] gap-10 px-6 pb-16 pt-28 md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] md:items-center md:gap-12 md:pb-20 md:pt-32">
        <div className="order-2 min-w-0 md:order-1" data-testid="home-hero-copy">
          <h1 className="animate-rise break-words font-display text-[3.5rem] leading-[0.9] tracking-wide text-cream sm:text-7xl md:text-8xl lg:text-[7rem]">
            {home?.heroTitle ?? brand}
          </h1>
          <p className="animate-rise-delay mt-5 max-w-xl text-base leading-relaxed text-cream/80 md:text-lg">
            {home?.heroSubtitle ?? footerSlogan ?? copy.home.subtitle}
          </p>
          <div className="animate-rise-delay mt-8 flex flex-wrap gap-3">
            <Link
              href={isSafeHref(home?.ctaPrimaryHref) ? home.ctaPrimaryHref : "/contactos"}
              className="inline-flex min-h-12 items-center rounded-md bg-accent px-6 font-semibold text-white transition hover:bg-accent-strong"
            >
              {home?.ctaPrimaryLabel ?? copy.cta.enroll}
            </Link>
            {isSafeHref(home?.ctaSecondaryHref) ? (
              <Link
                href={home.ctaSecondaryHref}
                className="inline-flex min-h-12 items-center rounded-md border border-line-strong px-6 font-semibold text-cream transition hover:border-accent hover:text-accent-bright"
              >
                {home.ctaSecondaryLabel ?? copy.cta.learnMore}
              </Link>
            ) : null}
          </div>
          <HeroStats locale={locale} stats={stats} nextSlot={nextSlot} today={today} />
        </div>

        <div className="relative order-1 w-full md:order-2" data-testid="home-hero-media">
          {isFeature ? (
            <div
              className="relative mx-auto flex aspect-[4/5] max-w-md items-center justify-center sm:aspect-[5/6] md:min-h-[480px] md:max-w-none md:aspect-auto"
              data-testid="home-hero-feature"
            >
              {heroImage ? (
                <Image
                  src={heroImage}
                  alt={alt}
                  fill
                  priority
                  fetchPriority="high"
                  sizes={HERO_FEATURE_SIZES}
                  quality={HERO_IMAGE_QUALITY}
                  unoptimized={!isConfiguredMediaUrl(heroImage)}
                  className="object-contain"
                  style={{ objectPosition: position }}
                />
              ) : (
                <BrandCover clubName={brand} subtitle={copy.home.brandCoverClub} />
              )}
            </div>
          ) : (
            <div
              className="relative aspect-[4/5] overflow-hidden rounded-2xl border border-line bg-panel sm:aspect-[5/6] md:min-h-[520px] md:aspect-auto"
              data-testid="home-hero-background"
            >
              {heroImage ? (
                <>
                  <Image
                    src={heroImage}
                    alt={alt}
                    fill
                    priority
                    fetchPriority="high"
                    sizes={HERO_BACKGROUND_SIZES}
                    quality={HERO_IMAGE_QUALITY}
                    unoptimized={!isConfiguredMediaUrl(heroImage)}
                    className="object-cover"
                    style={{ objectPosition: position }}
                  />
                  <div aria-hidden className="absolute inset-0 bg-ink/35" />
                </>
              ) : (
                <BrandCover clubName={brand} subtitle={copy.home.brandCoverClub} />
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
