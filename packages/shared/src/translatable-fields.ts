/**
 * Registry of every public CMS text that can be translated per language.
 *
 * Portuguese is the source and lives on the entity itself. English, Spanish and French
 * are stored as `ContentTranslation` rows: DeepL is only a suggestion, a manual
 * override always wins.
 *
 * NEVER add: names of people, sponsors or the club, slugs, URLs, emails, phones, prices,
 * years, image keys or ids. Those must stay exactly as typed.
 */

export const PUBLIC_LOCALES_NON_PT = ["en", "es", "fr"] as const;
export type NonPtLocale = (typeof PUBLIC_LOCALES_NON_PT)[number];

export const CONTENT_ENTITY_TYPES = [
  "site_home",
  "site_settings",
  "page_content",
  "modality",
  "person",
  "person_milestone",
  "person_credential",
  "event",
  "post",
  "faq_item",
  "plan",
  "sponsor",
  "association_post",
  "history_milestone",
  "history_page",
  "contact_settings",
  "gallery_item",
  "gallery_album",
  "nav_item",
  "custom_page",
] as const;

export type ContentEntityType = (typeof CONTENT_ENTITY_TYPES)[number];

/**
 * Translatable fields per entity. Only human-readable copy.
 *
 * - `sponsor`: the Sponsor entity has no free-text column (name, logo, tier, notes are
 *   internal or proper names), so there is nothing to translate.
 * - `contact_settings`: address, phone, email, map and socials are data; opening hours are
 *   structured. No translatable text today.
 * - `history_page`: the "historia" PageContent, edited from /admin/historia.
 * - `site_settings`: also the «Quem lidera o clube» copy of /historia (presidentName is a
 *   proper name and stays out).
 * - `gallery_album`: album names are copy (themes, events), so they are translated too.
 */
export const TRANSLATABLE_FIELDS: Record<ContentEntityType, readonly string[]> = {
  site_home: [
    "heroTitle",
    "heroSubtitle",
    "bodyText",
    "ctaPrimaryLabel",
    "ctaSecondaryLabel",
    "clubIntro",
    "clubHeading",
    "clubLinkLabel",
    "clubPillar1Title",
    "clubPillar1Text",
    "clubPillar2Title",
    "clubPillar2Text",
    "clubPillar3Title",
    "clubPillar3Text",
    "quickInfoCtaLabel",
  ],
  site_settings: [
    "footerSlogan",
    "defaultSeoTitle",
    "defaultSeoDescription",
    "fightersWorldTitlesLabel",
    "leadershipTitle",
    "leadershipIntro",
    "presidentRoleLabel",
    "presidentQuote",
    "founderBlurb",
  ],
  page_content: ["title", "intro", "bodyMarkdown", "seoTitle", "seoDescription"],
  modality: ["name", "shortDescription", "description"],
  person: ["bio", "titles", "rank"],
  person_milestone: ["title", "detail"],
  person_credential: ["title"],
  event: ["title", "location", "description", "result"],
  post: ["title", "excerpt", "body"],
  faq_item: ["question", "answer", "category"],
  plan: ["name", "description"],
  sponsor: [],
  association_post: ["title", "eventTimeLabel", "description"],
  history_milestone: ["title", "body"],
  history_page: ["title", "intro", "bodyMarkdown", "seoTitle", "seoDescription"],
  contact_settings: [],
  gallery_item: ["alt"],
  gallery_album: ["name"],
  nav_item: ["label"],
  custom_page: ["title", "intro", "seoTitle", "seoDescription"],
};

/** Fields whose Portuguese value is a list of strings (stored joined by a newline). */
export const LIST_FIELDS: Partial<Record<ContentEntityType, readonly string[]>> = {
  person: ["titles"],
};

/** Fields edited in a multi-line editor (everything else is a single line). */
export const LONG_TEXT_FIELDS: ReadonlySet<string> = new Set([
  "bodyText",
  "clubIntro",
  "clubPillar1Text",
  "clubPillar2Text",
  "clubPillar3Text",
  "bodyMarkdown",
  "intro",
  "description",
  "shortDescription",
  "bio",
  "body",
  "detail",
  "excerpt",
  "answer",
  "result",
  "seoDescription",
  "defaultSeoDescription",
  "heroSubtitle",
  "titles",
  "content",
]);

/** True when a custom_page translation field should use a multi-line editor. */
export function isCustomPageLongTextField(field: string): boolean {
  if (LONG_TEXT_FIELDS.has(field)) return true;
  return /:(content|text|answer)$/.test(field);
}

/** The PageContent key that has its own admin screen and its own entity type. */
export const HISTORY_PAGE_KEY = "historia";

export function isKnownEntityType(value: unknown): value is ContentEntityType {
  return (
    typeof value === "string" && (CONTENT_ENTITY_TYPES as readonly string[]).includes(value)
  );
}

export function isKnownField(entityType: unknown, field: unknown): boolean {
  if (!isKnownEntityType(entityType) || typeof field !== "string") return false;
  if (TRANSLATABLE_FIELDS[entityType].includes(field)) return true;
  // Dynamic block text keys for custom pages (Prompt 10): b:<id>:<prop> …
  if (entityType === "custom_page") {
    // Lazy import avoided: pattern kept in sync with custom-pages.ts
    return (
      field.length <= 60 &&
      /^b:[a-zA-Z0-9_-]+:[a-zA-Z0-9_:-]+$/.test(field)
    );
  }
  return false;
}

export function isKnownLocale(value: unknown): value is NonPtLocale {
  return typeof value === "string" && (PUBLIC_LOCALES_NON_PT as readonly string[]).includes(value);
}

export function isListField(entityType: ContentEntityType, field: string): boolean {
  return LIST_FIELDS[entityType]?.includes(field) ?? false;
}

/** Entity types that actually carry translatable text. */
export function translatableEntityTypes(): ContentEntityType[] {
  return CONTENT_ENTITY_TYPES.filter((type) => TRANSLATABLE_FIELDS[type].length > 0);
}

/**
 * Canonical form of a Portuguese source before hashing or comparing:
 * Unicode NFC and trimmed. The API hashes this (SHA-256); the browser never hashes.
 */
export function normalizeSourceText(text: string): string {
  return text.normalize("NFC").trim();
}

/** A string-list field (e.g. a person's titles) as one translatable text. */
export function joinListValue(items: readonly string[]): string {
  return items
    .map((item) => item.trim())
    .filter(Boolean)
    .join("\n");
}

export function splitListValue(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);
}

/** Portuguese value of one field as a single text (lists are joined, null becomes ""). */
export function ptFieldText(value: unknown): string {
  if (Array.isArray(value)) {
    return joinListValue(value.filter((item): item is string => typeof item === "string"));
  }
  return typeof value === "string" ? value : "";
}

/** Entity reference of a CMS page: the history page has its own entity type. */
export function pageEntityRef(page: { id: string; key: string }): {
  entityType: ContentEntityType;
  entityId: string;
} {
  return page.key === HISTORY_PAGE_KEY
    ? { entityType: "history_page", entityId: HISTORY_PAGE_KEY }
    : { entityType: "page_content", entityId: page.id };
}

export const TRANSLATION_SOURCES = ["deepl", "manual"] as const;
export type TranslationSource = (typeof TRANSLATION_SOURCES)[number];

/** missing: no row. deepl/manual: row matches the current Portuguese. stale: Portuguese changed since. */
export type TranslationStatus = "missing" | "deepl" | "manual" | "stale";

export const TRANSLATION_STATUSES: readonly TranslationStatus[] = [
  "missing",
  "deepl",
  "manual",
  "stale",
];

export function isTranslationStatus(value: unknown): value is TranslationStatus {
  return typeof value === "string" && (TRANSLATION_STATUSES as readonly string[]).includes(value);
}

export function translationStatus(
  row: { source: TranslationSource; sourceHash: string } | null | undefined,
  currentPtHash: string,
): TranslationStatus {
  if (!row) return "missing";
  if (row.sourceHash !== currentPtHash) return "stale";
  return row.source === "manual" ? "manual" : "deepl";
}

/**
 * Admin areas, aligned with the revalidation areas of the web app (ADMIN_AREA_TAGS),
 * and the entity types edited in each.
 */
export const TRANSLATION_AREAS = {
  home: { label: "Página inicial", entityTypes: ["site_home"] },
  settings: { label: "Definições", entityTypes: ["site_settings"] },
  pages: { label: "Páginas", entityTypes: ["page_content", "custom_page"] },
  history: { label: "História", entityTypes: ["history_page", "history_milestone"] },
  modalities: { label: "Modalidades", entityTypes: ["modality"] },
  people: {
    label: "Lutadores / Treinadores",
    entityTypes: ["person", "person_milestone", "person_credential"],
  },
  events: { label: "Eventos", entityTypes: ["event"] },
  posts: { label: "Notícias", entityTypes: ["post"] },
  faq: { label: "Perguntas frequentes", entityTypes: ["faq_item"] },
  plans: { label: "Planos", entityTypes: ["plan"] },
  associacao: { label: "Associação", entityTypes: ["association_post"] },
  gallery: { label: "Galeria", entityTypes: ["gallery_item", "gallery_album"] },
  menu: { label: "Menu", entityTypes: ["nav_item"] },
} as const satisfies Record<string, { label: string; entityTypes: readonly ContentEntityType[] }>;

export type TranslationArea = keyof typeof TRANSLATION_AREAS;

export function isTranslationArea(value: unknown): value is TranslationArea {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(TRANSLATION_AREAS, value);
}

export function areaOfEntityType(entityType: ContentEntityType): TranslationArea | null {
  for (const [area, config] of Object.entries(TRANSLATION_AREAS)) {
    if ((config.entityTypes as readonly string[]).includes(entityType)) {
      return area as TranslationArea;
    }
  }
  return null;
}
