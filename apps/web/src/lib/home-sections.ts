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

export const HOME_SECTION_LABELS_PT: Record<HomeSectionKey, string> = {
  club: "O clube",
  modalities: "Modalidades",
  schedule: "Horários",
  people: "Coaches e lutadores",
  plans: "Preços",
  newsEvents: "Eventos e notícias",
  sponsors: "Patrocinadores",
  faq: "FAQ",
  contact: "Contactos",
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
