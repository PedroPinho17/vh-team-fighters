import Image from "next/image";
import Link from "next/link";
import { normalizeHeroImageMode, normalizeHeroImagePosition } from "@vh/shared";
import type { PublicLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { isConfiguredMediaUrl } from "@/lib/utils";
import type { HomeData } from "./types";

type Props = {
  locale: PublicLocale;
  home: HomeData | null;
  heroImage: string | null;
  clubName?: string | null;
  footerSlogan?: string | null;
};

function crestAlt(locale: PublicLocale, clubName?: string | null): string {
  const name = clubName?.trim() || "VH Team Fighters";
  return t(locale).home.heroCrestAlt.replace("{clubName}", name);
}

function HeroCopy({
  locale,
  home,
  clubName,
  footerSlogan,
}: Omit<Props, "heroImage">) {
  const copy = t(locale);
  return (
    <>
      <span aria-hidden className="animate-rise mb-6 block h-1 w-14 bg-accent" />
      <h1 className="animate-rise break-words font-display text-6xl leading-[0.9] tracking-wide text-cream sm:text-7xl md:text-8xl lg:text-9xl">
        {home?.heroTitle ?? clubName ?? "VH Team Fighters"}
      </h1>
      <p className="animate-rise-delay mt-4 max-w-xl text-lg text-cream/80 md:text-xl">
        {home?.heroSubtitle ?? footerSlogan ?? copy.home.subtitle}
      </p>
      <div className="animate-rise-delay mt-8 flex flex-wrap gap-3">
        <Link
          href={home?.ctaPrimaryHref ?? "/contactos"}
          className="inline-flex h-12 items-center rounded-md bg-accent px-6 font-semibold text-white transition hover:bg-accent-strong"
        >
          {home?.ctaPrimaryLabel ?? copy.cta.enroll}
        </Link>
        {home?.ctaSecondaryHref && (
          <Link
            href={home.ctaSecondaryHref}
            className="inline-flex h-12 items-center rounded-md border border-cream/30 px-6 font-semibold text-cream transition hover:border-accent hover:text-accent-bright"
          >
            {home.ctaSecondaryLabel ?? copy.cta.learnMore}
          </Link>
        )}
      </div>
    </>
  );
}

function BackgroundHero({ locale, home, heroImage, clubName, footerSlogan }: Props) {
  const backgroundPosition = normalizeHeroImagePosition(home?.heroImagePosition);
  return (
    <section className="relative min-h-[100svh] overflow-hidden" data-testid="home-hero-background">
      <div
        className="absolute inset-0 bg-ink bg-cover"
        style={
          heroImage
            ? { backgroundImage: `url(${heroImage})`, backgroundPosition }
            : undefined
        }
        role={heroImage ? "img" : undefined}
        aria-label={heroImage ? home?.heroTitle ?? "VH Team Fighters" : undefined}
      />
      {/* Dark overlay so cream text stays AA over any photo. */}
      {heroImage && <div className="absolute inset-0 bg-ink/75" data-testid="hero-overlay" />}
      <div className="absolute inset-x-0 bottom-0 h-px bg-line" />
      <div className="relative mx-auto flex min-h-[100svh] max-w-6xl flex-col justify-end px-5 pb-20 pt-32">
        <HeroCopy locale={locale} home={home} clubName={clubName} footerSlogan={footerSlogan} />
      </div>
    </section>
  );
}

function FeatureHero({ locale, home, heroImage, clubName, footerSlogan }: Props) {
  const alt = crestAlt(locale, clubName);
  return (
    <section
      className="relative overflow-hidden bg-gradient-to-br from-ink via-ink to-panel"
      data-testid="home-hero-feature"
    >
      <div className="absolute inset-x-0 bottom-0 h-px bg-line" />
      <div className="relative mx-auto grid max-w-6xl gap-10 px-5 pb-16 pt-28 md:grid-cols-2 md:items-center md:gap-12 md:pb-20 md:pt-32">
        <div
          className="order-1 flex w-full justify-center md:order-2"
          data-testid="home-hero-feature-media"
        >
          {heroImage ? (
            // Width on this box (not a shrink-to-fit card): fill needs a non-zero containing block.
            // No bordered panel — transparent crest sits on the section gradient (no hero cards).
            <div className="relative aspect-square w-full max-w-[280px] md:max-w-[460px]">
              <Image
                src={heroImage}
                alt={alt}
                fill
                priority
                sizes="(max-width: 768px) 70vw, 460px"
                unoptimized={!isConfiguredMediaUrl(heroImage)}
                className="object-contain"
              />
            </div>
          ) : null}
        </div>
        <div className="order-2 md:order-1" data-testid="home-hero-feature-copy">
          <HeroCopy locale={locale} home={home} clubName={clubName} footerSlogan={footerSlogan} />
        </div>
      </div>
    </section>
  );
}

export function HomeHero({ locale, home, heroImage, clubName, footerSlogan }: Props) {
  const mode = normalizeHeroImageMode(home?.heroImageMode);

  if (!heroImage) {
    return (
      <BackgroundHero
        locale={locale}
        home={home}
        heroImage={null}
        clubName={clubName}
        footerSlogan={footerSlogan}
      />
    );
  }

  if (mode === "FEATURE") {
    return (
      <FeatureHero
        locale={locale}
        home={home}
        heroImage={heroImage}
        clubName={clubName}
        footerSlogan={footerSlogan}
      />
    );
  }

  return (
    <BackgroundHero
      locale={locale}
      home={home}
      heroImage={heroImage}
      clubName={clubName}
      footerSlogan={footerSlogan}
    />
  );
}
