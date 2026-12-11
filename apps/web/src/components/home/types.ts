import type { HeroImageMode } from "@vh/shared";
import type { PublicPersonModality } from "@/lib/people-public";

export type HomeData = {
  heroTitle: string;
  heroSubtitle: string;
  bodyText: string;
  ctaPrimaryLabel: string;
  ctaPrimaryHref: string;
  ctaSecondaryLabel?: string | null;
  ctaSecondaryHref?: string | null;
  heroImageKey?: string | null;
  /** Club crest for map pin / chrome; same key as branding. */
  logoKey?: string | null;
  /** CSS background-position; keywords or `x% y%`. */
  heroImagePosition?: string | null;
  /** Full-bleed photo vs contained emblem; identical across locales. */
  heroImageMode?: HeroImageMode | null;
  clubIntro?: string | null;
  clubHeading?: string | null;
  clubLinkLabel?: string | null;
  clubPillar1Icon?: string | null;
  clubPillar1Title?: string | null;
  clubPillar1Text?: string | null;
  clubPillar2Icon?: string | null;
  clubPillar2Title?: string | null;
  clubPillar2Text?: string | null;
  clubPillar3Icon?: string | null;
  clubPillar3Title?: string | null;
  clubPillar3Text?: string | null;
  quickInfoCtaLabel?: string | null;
  sectionOrder?: string[] | null;
  sectionVisibility?: Record<string, boolean> | null;
  updatedAt?: string | Date | null;
};

export type HomePerson = {
  id: string;
  name: string;
  role: string;
  bio: string;
  titles?: string[];
  photoKey?: string | null;
  /** Athletes only: shown as a "{peso} kg" tag on the home card. */
  weightKg?: number | null;
  featuredOnHome?: boolean | null;
  modalityId?: string | null;
  primaryModalityId?: string | null;
  modalityIds?: string[];
  modalities?: PublicPersonModality[];
  /** Resolved from site modalities when modalityId is set (legacy single name). */
  modalityName?: string | null;
};

export type HomeEvent = { id: string; title: string; date: string; location?: string | null };

export type HomePost = {
  id: string;
  title: string;
  slug: string;
  excerpt?: string | null;
  publishedAt?: string | null;
};

export type HomeContact = {
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  instagramUrl?: string | null;
  facebookUrl?: string | null;
  youtubeUrl?: string | null;
  mapEmbedUrl?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  openingHours?: Array<{ day: string; open?: string; close?: string; closed?: boolean }> | null;
};
