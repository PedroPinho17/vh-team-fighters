import { normalizeHeroImageMode, normalizeHeroImagePosition, type HeroImageMode } from "@vh/shared";
import type { HomeSectionKey } from "@/lib/home-sections";

export type HomeAdminFields = {
  heroTitle: string;
  heroSubtitle: string;
  bodyText: string;
  ctaPrimaryLabel: string;
  ctaPrimaryHref: string;
  ctaSecondaryLabel: string;
  ctaSecondaryHref: string;
  clubIntro: string;
  quickInfoCtaLabel: string;
};

/** Pure builder for the admin homepage PUT body (tested without mounting the form). */
export function buildHomeUpdatePayload(input: {
  fields: HomeAdminFields;
  sectionOrder: HomeSectionKey[];
  sectionVisibility: Record<HomeSectionKey, boolean>;
  heroImageKey: string | null;
  heroImagePosition: string | null;
  heroImageMode: HeroImageMode;
  logoKey: string | null;
  faviconKey: string | null;
}) {
  const { fields } = input;
  return {
    heroTitle: fields.heroTitle,
    heroSubtitle: fields.heroSubtitle,
    bodyText: fields.bodyText,
    ctaPrimaryLabel: fields.ctaPrimaryLabel,
    ctaPrimaryHref: fields.ctaPrimaryHref,
    ctaSecondaryLabel: fields.ctaSecondaryLabel || null,
    ctaSecondaryHref: fields.ctaSecondaryHref || null,
    clubIntro: fields.clubIntro || null,
    quickInfoCtaLabel: fields.quickInfoCtaLabel || null,
    sectionOrder: input.sectionOrder,
    sectionVisibility: input.sectionVisibility,
    heroImageKey: input.heroImageKey,
    heroImagePosition: input.heroImagePosition
      ? normalizeHeroImagePosition(input.heroImagePosition)
      : null,
    heroImageMode: normalizeHeroImageMode(input.heroImageMode),
    logoKey: input.logoKey,
    faviconKey: input.faviconKey,
  };
}
