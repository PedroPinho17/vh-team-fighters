import type { PublicSponsor } from "@/lib/site-content";

export type SponsorTier = PublicSponsor["tier"];

export const SPONSOR_TIER_ORDER: readonly SponsorTier[] = ["OURO", "PRATA", "BRONZE"];

/** Anchor of the «become a sponsor» block on /patrocinadores (linked from the homepage). */
export const BECOME_SPONSOR_ANCHOR = "ser-patrocinador";

/** Light plate behind every logo: logos keep their own colours on the dark site. */
export const SPONSOR_PLATE_CLASS =
  "flex items-center justify-center rounded-[10px] bg-[#F4F1EA] p-4 text-center";

/** Same order as the backoffice list: `order`, then name. */
export function sortSponsors(sponsors: readonly PublicSponsor[]): PublicSponsor[] {
  return [...sponsors].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, "pt"));
}

/**
 * «tiers» when the active sponsors use more than one tier; «flat» when they all share one
 * (no tier labels or sections then: one grid of equal logos).
 */
export function sponsorLayoutMode(sponsors: readonly PublicSponsor[]): "tiers" | "flat" {
  return new Set(sponsors.map((s) => s.tier)).size > 1 ? "tiers" : "flat";
}

/** Non-empty tiers in Ouro → Prata → Bronze order, each sorted. */
export function groupSponsorsByTier(
  sponsors: readonly PublicSponsor[],
): { tier: SponsorTier; items: PublicSponsor[] }[] {
  return SPONSOR_TIER_ORDER.map((tier) => ({
    tier,
    items: sortSponsors(sponsors.filter((s) => s.tier === tier)),
  })).filter((group) => group.items.length > 0);
}

/** Only the fields the public site may show (never amounts or internal notes). */
export function publicSponsorFields(s: PublicSponsor): PublicSponsor {
  return {
    id: s.id,
    name: s.name,
    logoUrl: s.logoUrl,
    websiteUrl: s.websiteUrl ?? null,
    tier: s.tier,
    order: s.order,
  };
}

/** `mailto:` for «Pedir dossiê»; null without a contact email. */
export function sponsorDossierMailto(email: string | null | undefined, subject: string): string | null {
  const to = email?.trim();
  if (!to) return null;
  return `mailto:${to}?subject=${encodeURIComponent(subject)}`;
}
