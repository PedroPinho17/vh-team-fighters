import {
  PUBLIC_LOCALES_NON_PT,
  TRANSLATION_AREAS,
  areaOfEntityType,
  type ContentEntityType,
  type NonPtLocale,
  type TranslationArea,
  type TranslationSource,
  type TranslationStatus,
} from "@vh/shared";
import { adminFetch } from "@/lib/admin-api";
import { ADMIN_AREA_TAGS, type SiteTag } from "@/lib/cache-tags";

export type { ContentEntityType, NonPtLocale, TranslationArea, TranslationStatus };

export type TranslationLocale = "pt" | NonPtLocale;

export const TRANSLATION_LOCALES: readonly TranslationLocale[] = ["pt", ...PUBLIC_LOCALES_NON_PT];

export const LOCALE_TAB_LABELS: Record<TranslationLocale, string> = {
  pt: "PT",
  en: "EN",
  es: "ES",
  fr: "FR",
};

export const LOCALE_NAMES_PT: Record<TranslationLocale, string> = {
  pt: "Português",
  en: "Inglês",
  es: "Espanhol",
  fr: "Francês",
};

export type TranslationItem = {
  entityType: ContentEntityType;
  entityId: string;
  field: string;
  locale: NonPtLocale;
  value: string;
  source: TranslationSource | null;
  status: TranslationStatus;
  sourceHash: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
};

export type EntityTranslations = {
  entityType: ContentEntityType;
  entityId: string;
  label: string;
  pt: Record<string, string>;
  items: TranslationItem[];
};

export type OverviewItem = {
  area: TranslationArea | null;
  entityType: ContentEntityType;
  entityId: string;
  label: string;
  field: string;
  locale: NonPtLocale;
  status: TranslationStatus;
};

export type LocaleCounts = Record<TranslationStatus, number>;

export type TranslationsOverview = {
  counts: Record<NonPtLocale, LocaleCounts>;
  total: number;
  truncated: boolean;
  items: OverviewItem[];
};

// ------------------------------------------------------------------- status copy

export type StatusBadge = { label: string; className: string };

const BADGE_BASE = "inline-flex items-center rounded-sm border px-2 py-0.5 text-xs font-semibold";

/** pt-PT label and colours of a translation status (shared by the field tabs and the overview). */
export function statusBadge(status: TranslationStatus): StatusBadge {
  switch (status) {
    case "manual":
      return { label: "Manual", className: `${BADGE_BASE} border-emerald-400/40 bg-emerald-500/10 text-emerald-100` };
    case "deepl":
      return { label: "Automática", className: `${BADGE_BASE} border-sky-400/40 bg-sky-500/10 text-sky-100` };
    case "stale":
      return { label: "Desatualizada", className: `${BADGE_BASE} border-amber-400/40 bg-amber-500/10 text-amber-100` };
    default:
      return { label: "Em falta", className: `${BADGE_BASE} border-line-strong bg-panel-2 text-muted` };
  }
}

/** Lower case wording for tables ("em falta", "automática", ...). */
export function statusLabelLower(status: TranslationStatus): string {
  return statusBadge(status).label.toLowerCase();
}

export const STATUS_FILTER_OPTIONS: ReadonlyArray<{ value: TranslationStatus; label: string }> = [
  { value: "missing", label: "Em falta" },
  { value: "stale", label: "Desatualizada" },
  { value: "deepl", label: "Automática" },
  { value: "manual", label: "Manual" },
];

export const AREA_FILTER_OPTIONS: ReadonlyArray<{ value: TranslationArea; label: string }> = (
  Object.entries(TRANSLATION_AREAS) as Array<[TranslationArea, { label: string }]>
).map(([value, config]) => ({ value, label: config.label }));

/** pt-PT label of every translatable field. */
export const FIELD_LABELS_PT: Record<string, string> = {
  heroTitle: "Título hero",
  heroSubtitle: "Subtítulo",
  bodyText: "Texto (legado)",
  ctaPrimaryLabel: "CTA principal",
  ctaSecondaryLabel: "CTA secundário",
  clubIntro: "Introdução «O clube»",
  quickInfoCtaLabel: "CTA faixa rápida",
  footerSlogan: "Slogan do rodapé",
  defaultSeoTitle: "Título SEO por defeito",
  defaultSeoDescription: "Descrição SEO por defeito",
  title: "Título",
  intro: "Introdução",
  bodyMarkdown: "Texto",
  seoTitle: "Título SEO",
  seoDescription: "Descrição SEO",
  name: "Nome",
  shortDescription: "Descrição curta",
  description: "Descrição",
  bio: "Biografia",
  titles: "Títulos (um por linha)",
  location: "Local",
  result: "Resultado",
  excerpt: "Resumo",
  body: "Texto",
  question: "Pergunta",
  answer: "Resposta",
  category: "Categoria",
  eventTimeLabel: "Hora do evento",
  alt: "Descrição da foto",
};

export function fieldLabel(field: string): string {
  return FIELD_LABELS_PT[field] ?? field;
}

// ------------------------------------------------------------- admin area helpers

const ENTITY_TAGS: Record<ContentEntityType, readonly SiteTag[]> = {
  site_home: ADMIN_AREA_TAGS.home,
  site_settings: [...ADMIN_AREA_TAGS.settings, ...ADMIN_AREA_TAGS.associacao],
  page_content: ADMIN_AREA_TAGS.pages,
  modality: [...ADMIN_AREA_TAGS.modalities, ...ADMIN_AREA_TAGS.schedule],
  person: ADMIN_AREA_TAGS.people,
  event: ADMIN_AREA_TAGS.events,
  post: ADMIN_AREA_TAGS.posts,
  faq_item: ADMIN_AREA_TAGS.faq,
  plan: ADMIN_AREA_TAGS.plans,
  sponsor: ADMIN_AREA_TAGS.sponsors,
  association_post: ADMIN_AREA_TAGS.associacao,
  history_milestone: ADMIN_AREA_TAGS.history,
  history_page: ADMIN_AREA_TAGS.history,
  contact_settings: ADMIN_AREA_TAGS.contact,
  gallery_item: ADMIN_AREA_TAGS.gallery,
};

/** Data Cache tags to revalidate after changing a translation of this entity type. */
export function translationTagsForEntity(entityType: ContentEntityType): readonly SiteTag[] {
  return ENTITY_TAGS[entityType];
}

const EDIT_HREFS: Record<ContentEntityType, string | null> = {
  site_home: "/admin/home",
  site_settings: "/admin/definicoes",
  page_content: "/admin/paginas",
  modality: "/admin/modalidades",
  person: "/admin/people",
  event: "/admin/events",
  post: "/admin/posts",
  faq_item: "/admin/faq",
  plan: "/admin/planos",
  sponsor: null,
  association_post: "/admin/associacao",
  history_milestone: "/admin/historia",
  history_page: "/admin/historia",
  contact_settings: null,
  gallery_item: "/admin/gallery",
};

/** Admin screen where an entity (and its translations) is edited. */
export function editHrefForEntity(entityType: ContentEntityType): string | null {
  return EDIT_HREFS[entityType];
}

export function areaLabel(area: TranslationArea | null): string {
  return area ? TRANSLATION_AREAS[area].label : "—";
}

export function areaForEntityType(entityType: ContentEntityType): TranslationArea | null {
  return areaOfEntityType(entityType);
}

// ---------------------------------------------------------------- field behaviour

/** The item for a field and locale, or undefined while the translations are loading. */
export function findItem(
  items: readonly TranslationItem[] | null | undefined,
  field: string,
  locale: NonPtLocale,
): TranslationItem | undefined {
  return items?.find((item) => item.field === field && item.locale === locale);
}

/** What the tab shows for a locale: the stored value, or the unsaved draft being typed. */
export function tabValue(item: TranslationItem | undefined, draft: string | undefined): string {
  return draft ?? item?.value ?? "";
}

export function isDraftDirty(item: TranslationItem | undefined, draft: string | undefined): boolean {
  return draft !== undefined && draft !== (item?.value ?? "");
}

export type FieldActionState = {
  canSave: boolean;
  canGenerate: boolean;
  canReset: boolean;
  /** Why DeepL is unavailable, shown as a hint under the buttons. */
  hint: string | null;
};

export const DEEPL_UNAVAILABLE_HINT =
  "DeepL não está configurado. Escreve a tradução à mão ou configura DEEPL_API_KEY no servidor.";
export const SAVE_PT_FIRST_HINT = "Escreve primeiro o texto em português.";

/** Which buttons a non-Portuguese tab enables. */
export function fieldActionState(opts: {
  item: TranslationItem | undefined;
  draft: string | undefined;
  ptValue: string;
  deeplConfigured: boolean;
  busy: boolean;
  disabled: boolean;
}): FieldActionState {
  const hasPt = opts.ptValue.trim().length > 0;
  const blocked = opts.busy || opts.disabled;
  const value = tabValue(opts.item, opts.draft);
  const manual = opts.item?.source === "manual";
  return {
    canSave: !blocked && hasPt && isDraftDirty(opts.item, opts.draft) && value.trim().length > 0,
    canGenerate: !blocked && hasPt && opts.deeplConfigured,
    canReset: !blocked && manual,
    hint: !hasPt ? SAVE_PT_FIRST_HINT : !opts.deeplConfigured ? DEEPL_UNAVAILABLE_HINT : null,
  };
}

/** Sum of every locale's counts for the "needs attention" summary. */
export function attentionCount(counts: LocaleCounts): number {
  return counts.missing + counts.stale;
}

// ------------------------------------------------------------------------- API

const BASE = "/api/admin/translations";

export type MutationTags = { tags: string[] };

export function fetchEntityTranslations(
  entityType: ContentEntityType,
  entityId: string,
): Promise<EntityTranslations> {
  const query = new URLSearchParams({ entityType, entityId });
  return adminFetch<EntityTranslations>(`${BASE}?${query}`);
}

export function fetchDeeplStatus(): Promise<{ configured: boolean }> {
  return adminFetch<{ configured: boolean }>(`${BASE}/deepl-status`);
}

export function fetchTranslationsOverview(filters: {
  area?: TranslationArea | "";
  locale?: NonPtLocale | "";
  status?: TranslationStatus | "";
}): Promise<TranslationsOverview> {
  const query = new URLSearchParams();
  if (filters.area) query.set("area", filters.area);
  if (filters.locale) query.set("locale", filters.locale);
  if (filters.status) query.set("status", filters.status);
  const suffix = query.toString();
  return adminFetch<TranslationsOverview>(`${BASE}/overview${suffix ? `?${suffix}` : ""}`);
}

export function saveManualTranslation(input: {
  entityType: ContentEntityType;
  entityId: string;
  field: string;
  locale: NonPtLocale;
  value: string;
}): Promise<MutationTags & { item: TranslationItem }> {
  return adminFetch(BASE, { method: "PUT", body: JSON.stringify(input) });
}

export function generateTranslations(input: {
  entityType: ContentEntityType;
  entityId: string;
  field?: string;
  locale?: NonPtLocale;
}): Promise<MutationTags & { generated: number; skipped: number; items: TranslationItem[] }> {
  return adminFetch(`${BASE}/generate`, { method: "POST", body: JSON.stringify(input) });
}

export function deleteManualTranslation(input: {
  entityType: ContentEntityType;
  entityId: string;
  field: string;
  locale: NonPtLocale;
}): Promise<MutationTags & { deleted: number }> {
  const query = new URLSearchParams(input);
  return adminFetch(`${BASE}?${query}`, { method: "DELETE" });
}

/** Success copy after "Traduzir tudo". */
export function generateSummary(result: { generated: number; skipped: number }): string {
  if (result.generated === 0) {
    return "Nada para traduzir: tudo já está traduzido ou tem tradução manual.";
  }
  const done = result.generated === 1 ? "1 tradução gerada" : `${result.generated} traduções geradas`;
  const kept =
    result.skipped > 0
      ? ` (${result.skipped} ${result.skipped === 1 ? "mantida" : "mantidas"} como estava)`
      : "";
  return `${done}${kept}. Podes revê-las e editá-las.`;
}
