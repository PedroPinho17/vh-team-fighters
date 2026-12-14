import {
  normalizeHeroImageMode,
  normalizeHeroImagePosition,
  type HeroImageMode,
} from "@vh/shared";
import type { HomeSectionKey } from "@/lib/home-sections";
import { clubPillarFieldForSave } from "@/lib/home-club-pillars";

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
  loginImageKey?: string | null;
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
    clubHeading: clubPillarFieldForSave("clubHeading", fields.clubHeading),
    clubLinkLabel: clubPillarFieldForSave("clubLinkLabel", fields.clubLinkLabel),
    clubPillar1Icon: clubPillarFieldForSave("clubPillar1Icon", fields.clubPillar1Icon),
    clubPillar1Title: clubPillarFieldForSave("clubPillar1Title", fields.clubPillar1Title),
    clubPillar1Text: clubPillarFieldForSave("clubPillar1Text", fields.clubPillar1Text),
    clubPillar2Icon: clubPillarFieldForSave("clubPillar2Icon", fields.clubPillar2Icon),
    clubPillar2Title: clubPillarFieldForSave("clubPillar2Title", fields.clubPillar2Title),
    clubPillar2Text: clubPillarFieldForSave("clubPillar2Text", fields.clubPillar2Text),
    clubPillar3Icon: clubPillarFieldForSave("clubPillar3Icon", fields.clubPillar3Icon),
    clubPillar3Title: clubPillarFieldForSave("clubPillar3Title", fields.clubPillar3Title),
    clubPillar3Text: clubPillarFieldForSave("clubPillar3Text", fields.clubPillar3Text),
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
    loginImageKey: input.loginImageKey ?? null,
  };
}
