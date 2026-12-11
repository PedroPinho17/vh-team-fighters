import {
  normalizeHeroImageMode,
  normalizeHeroImagePosition,
  type HeroImageMode,
} from "@vh/shared";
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
  clubHeading: string;
  clubLinkLabel: string;
  clubPillar1Icon: string;
  clubPillar1Title: string;
  clubPillar1Text: string;
  clubPillar2Icon: string;
  clubPillar2Title: string;
  clubPillar2Text: string;
  clubPillar3Icon: string;
  clubPillar3Title: string;
  clubPillar3Text: string;
  quickInfoCtaLabel: string;
};

function emptyToNull(value: string): string | null {
  return value.trim() ? value.trim() : null;
}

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
    clubHeading: emptyToNull(fields.clubHeading),
    clubLinkLabel: emptyToNull(fields.clubLinkLabel),
    clubPillar1Icon: emptyToNull(fields.clubPillar1Icon),
    clubPillar1Title: emptyToNull(fields.clubPillar1Title),
    clubPillar1Text: emptyToNull(fields.clubPillar1Text),
    clubPillar2Icon: emptyToNull(fields.clubPillar2Icon),
    clubPillar2Title: emptyToNull(fields.clubPillar2Title),
    clubPillar2Text: emptyToNull(fields.clubPillar2Text),
    clubPillar3Icon: emptyToNull(fields.clubPillar3Icon),
    clubPillar3Title: emptyToNull(fields.clubPillar3Title),
    clubPillar3Text: emptyToNull(fields.clubPillar3Text),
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
