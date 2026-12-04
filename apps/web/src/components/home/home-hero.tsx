import Link from "next/link";
import { normalizeHeroImagePosition } from "@vh/shared";
import type { PublicLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import type { HomeData } from "./types";

type Props = {
  locale: PublicLocale;
  home: HomeData | null;
  heroImage: string | null;
  clubName?: string | null;
  footerSlogan?: string | null;
};

export function HomeHero({ locale, home, heroImage, clubName, footerSlogan }: Props) {
  const copy = t(locale);
  const backgroundPosition = normalizeHeroImagePosition(home?.heroImagePosition);
  return (
    <section className="relative min-h-[100svh] overflow-hidden">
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
      {heroImage && <div className="absolute inset-0 bg-ink/70 md:bg-ink/60" />}
      <div className="absolute inset-x-0 bottom-0 h-px bg-line" />
      <div className="relative mx-auto flex min-h-[100svh] max-w-6xl flex-col justify-end px-5 pb-20 pt-32">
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
      </div>
    </section>
  );
}
