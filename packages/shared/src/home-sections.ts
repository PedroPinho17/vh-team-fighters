export const HOME_SECTION_KEYS = [
  "club",
  "modalities",
  "schedule",
  "people",
  "plans",
  "newsEvents",
  "sponsors",
  "faq",
  "contact",
] as const;

export type HomeSectionKey = (typeof HOME_SECTION_KEYS)[number];

export const DEFAULT_HOME_SECTION_ORDER: HomeSectionKey[] = [...HOME_SECTION_KEYS];

export const DEFAULT_HOME_SECTION_VISIBILITY: Record<HomeSectionKey, boolean> = {
  club: true,
  modalities: true,
  schedule: true,
  people: true,
  plans: true,
  newsEvents: true,
  sponsors: true,
  faq: true,
  contact: true,
};

export function normalizeHomeSectionOrder(raw?: string[] | null): HomeSectionKey[] {
  const seen = new Set<HomeSectionKey>();
  const out: HomeSectionKey[] = [];
  for (const key of raw ?? []) {
    if ((HOME_SECTION_KEYS as readonly string[]).includes(key) && !seen.has(key as HomeSectionKey)) {
      seen.add(key as HomeSectionKey);
      out.push(key as HomeSectionKey);
    }
  }
  for (const key of DEFAULT_HOME_SECTION_ORDER) {
    if (!seen.has(key)) out.push(key);
  }
  return out;
}

export function normalizeHomeSectionVisibility(
  raw?: Record<string, boolean> | null,
): Record<HomeSectionKey, boolean> {
  const out = { ...DEFAULT_HOME_SECTION_VISIBILITY };
  if (!raw) return out;
  for (const key of HOME_SECTION_KEYS) {
    if (typeof raw[key] === "boolean") out[key] = raw[key];
  }
  return out;
}

export function moveHomeSection(
  order: HomeSectionKey[],
  key: HomeSectionKey,
  dir: -1 | 1,
): HomeSectionKey[] {
  const index = order.indexOf(key);
  const target = index + dir;
  if (index < 0 || target < 0 || target >= order.length) return order;
  const next = [...order];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/**
 * Default homepage count: how many modalities may be featured, and how many people the team
 * block shows when nobody is marked (people marked as featured are not capped).
 */
export const HOME_FEATURED_MAX = 3;

/**
 * What a homepage block shows, from a list already in display order: the featured items
 * (at most `max`); when none is featured, the first `max` items.
 */
export function pickHomeFeatured<T extends { featuredOnHome?: boolean | null }>(
  items: readonly T[],
  max: number = HOME_FEATURED_MAX,
): T[] {
  const featured = items.filter((item) => item.featuredOnHome === true);
  return (featured.length > 0 ? featured : items).slice(0, max);
}

/**
 * What the homepage team carousel shows, from a list already in display order: every person
 * marked «Mostrar na página inicial» (no cap: the carousel pages through them all); when
 * nobody is marked, the first `fallbackCount` published people.
 */
export function pickHomePeople<T extends { featuredOnHome?: boolean | null }>(
  items: readonly T[],
  fallbackCount: number = HOME_FEATURED_MAX,
): T[] {
  const featured = items.filter((item) => item.featuredOnHome === true);
  return featured.length > 0 ? featured : items.slice(0, fallbackCount);
}

/** Only modalities still have a cap on «Mostrar na página inicial» (they are a fixed grid, not a carousel). */
export type HomeFeaturedKind = "modality";

const HOME_FEATURED_NOUNS: Record<HomeFeaturedKind, { plural: string; other: string; self: string }> = {
  modality: { plural: "modalidades", other: "outra modalidade", self: "esta" },
};

/** pt-PT error when the backoffice tries to feature one more modality than `max` (default HOME_FEATURED_MAX). */
export function homeFeaturedLimitMessage(
  kind: HomeFeaturedKind,
  max: number = HOME_FEATURED_MAX,
): string {
  const n = HOME_FEATURED_NOUNS[kind];
  return `Só é possível destacar ${max} ${n.plural} na página inicial. Retira o destaque a ${n.other} antes de destacar ${n.self}.`;
}
