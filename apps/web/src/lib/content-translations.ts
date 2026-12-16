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

/** One page of the overview: `total` counts every match, `items` only this page. */
export type TranslationsOverview = {
  counts: Record<NonPtLocale, LocaleCounts>;
  total: number;
  limit: number;
  offset: number;
  items: OverviewItem[];
};

export const OVERVIEW_PAGE_SIZE = 100;

export type OverviewPageInfo = {
  /** 1-based position of the first and last row shown ("1–100 de 240"). */
  from: number;
  to: number;
  total: number;
  hasPrev: boolean;
  hasNext: boolean;
  prevOffset: number;
  nextOffset: number;
};

/** Pagination numbers for the /admin/traducoes table. */
export function overviewPageInfo(
  overview: Pick<TranslationsOverview, "total" | "limit" | "offset"> & { items: readonly unknown[] },
): OverviewPageInfo {
  const { total, limit, offset } = overview;
  const shown = overview.items.length;
  return {
    from: shown === 0 ? 0 : offset + 1,
    to: offset + shown,
    total,
    hasPrev: offset > 0,
    hasNext: offset + shown < total,
    prevOffset: Math.max(0, offset - limit),
    nextOffset: offset + limit,
  };
}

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
  heroTitle: "Título",
  heroSubtitle: "Subtítulo",
  bodyText: "Texto de apresentação",
  ctaPrimaryLabel: "Botão principal: texto",
  ctaSecondaryLabel: "Botão secundário: texto",
  clubIntro: "Introdução «O clube»",
  clubHeading: "Título «O clube»",
  clubLinkLabel: "Atalho da história «O clube»",
  clubPillar1Title: "Cartão 1: título",
  clubPillar1Text: "Cartão 1: texto",
  clubPillar2Title: "Cartão 2: título",
  clubPillar2Text: "Cartão 2: texto",
  clubPillar3Title: "Cartão 3: título",
  clubPillar3Text: "Cartão 3: texto",
  quickInfoCtaLabel: "Botão da faixa rápida: texto",
  footerSlogan: "Slogan do rodapé",
  defaultSeoTitle: "Título para motores de pesquisa (predefinido)",
  defaultSeoDescription: "Descrição para motores de pesquisa (predefinida)",
  fightersWorldTitlesLabel: "Rótulo do indicador (Lutadores)",
  leadershipTitle: "Quem lidera o clube: título",
  leadershipIntro: "Quem lidera o clube: introdução",
  presidentRoleLabel: "Presidente: cargo",
  presidentQuote: "Presidente: citação",
  founderBlurb: "Fundador: texto curto",
  title: "Título",
  intro: "Introdução",
  bodyMarkdown: "Texto",
  seoTitle: "Título para motores de pesquisa",
  seoDescription: "Descrição para motores de pesquisa",
  name: "Nome",
  shortDescription: "Descrição curta",
  description: "Descrição",
  bio: "Biografia",
  titles: "Títulos (um por linha)",
  rank: "Grau",
  detail: "Detalhe",
  location: "Local",
  result: "Resultado",
  excerpt: "Resumo",
  body: "Texto",
  question: "Pergunta",
  answer: "Resposta",
  category: "Categoria",
  eventTimeLabel: "Hora do evento",
  alt: "Descrição da foto",
  label: "Nome no menu",
};

export function fieldLabel(field: string): string {
  return FIELD_LABELS_PT[field] ?? field;
}

// ------------------------------------------------------------- admin area helpers

const ENTITY_TAGS: Record<ContentEntityType, readonly SiteTag[]> = {
  site_home: ADMIN_AREA_TAGS.home,
  // «Quem lidera o clube» (/historia) is stored on SiteSettings too.
  site_settings: [...ADMIN_AREA_TAGS.settings, ...ADMIN_AREA_TAGS.associacao, ...ADMIN_AREA_TAGS.history],
  page_content: ADMIN_AREA_TAGS.pages,
  modality: [...ADMIN_AREA_TAGS.modalities, ...ADMIN_AREA_TAGS.schedule],
  person: ADMIN_AREA_TAGS.people,
  person_milestone: ADMIN_AREA_TAGS.people,
  person_credential: ADMIN_AREA_TAGS.people,
  event: ADMIN_AREA_TAGS.events,
  post: ADMIN_AREA_TAGS.posts,
  faq_item: ADMIN_AREA_TAGS.faq,
  plan: ADMIN_AREA_TAGS.plans,
  sponsor: ADMIN_AREA_TAGS.sponsors,
  association_post: ADMIN_AREA_TAGS.associacao,
  history_milestone: ADMIN_AREA_TAGS.history,
  // The history page copy also feeds the aggregated site-content payload ("pages").
  history_page: [...ADMIN_AREA_TAGS.history, ...ADMIN_AREA_TAGS.pages],
  contact_settings: ADMIN_AREA_TAGS.contact,
  gallery_item: ADMIN_AREA_TAGS.gallery,
  gallery_album: ADMIN_AREA_TAGS.gallery,
  nav_item: ADMIN_AREA_TAGS.menu,
  custom_page: [...ADMIN_AREA_TAGS.pages, ...ADMIN_AREA_TAGS.menu],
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
  person_milestone: "/admin/people",
  person_credential: "/admin/people",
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
  gallery_album: "/admin/gallery",
  nav_item: "/admin/menu",
  custom_page: "/admin/paginas",
};

export type EditHrefOptions = {
  /** Scroll/open the Traduções section after the item opens. */
  focusTranslations?: boolean;
};

/**
 * Admin screen where an entity (and its translations) is edited.
 * With `entityId`, adds `?edit=` (or `?page=` for page_content, `?album=` for gallery_album). Single-form pages
 * (home, definições, history_page) use `#traducoes` when focusing translations.
 */
export function editHrefForEntity(
  entityType: ContentEntityType,
  entityId?: string | null,
  options: EditHrefOptions = {},
): string | null {
  const base = EDIT_HREFS[entityType];
  if (!base) return null;

  const focus = options.focusTranslations === true;
  const singleFormHash = focus ? "#traducoes" : "";

  if (entityType === "site_home" || entityType === "site_settings" || entityType === "history_page") {
    return `${base}${singleFormHash}`;
  }

  if (!entityId) return base;

  const params = new URLSearchParams();
  if (entityType === "page_content") {
    params.set("page", entityId);
  } else if (entityType === "gallery_album") {
    // Albums share the Galeria screen with photos: `?album=` opens the album tab.
    params.set("album", entityId);
  } else {
    params.set("edit", entityId);
  }
  if (focus) params.set("focus", "translations");
  return `${base}?${params.toString()}`;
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

// --------------------------------------------------------- unsaved drafts (dirty)

/** True when any non-PT tab holds text that was typed but not saved yet. */
export function hasUnsavedDrafts(
  items: readonly TranslationItem[] | null | undefined,
  field: string,
  drafts: Partial<Record<NonPtLocale, string>>,
): boolean {
  return (Object.keys(drafts) as NonPtLocale[]).some((locale) =>
    isDraftDirty(findItem(items, field, locale), drafts[locale]),
  );
}

/** Dirty flags of several fields (keyed by field) -> is any of them dirty. */
export function anyDirty(flags: Readonly<Record<string, boolean>>): boolean {
  return Object.values(flags).some(Boolean);
}

/** Combine the form's own dirty flag with the unsaved translation drafts. */
export function combinedDirty(formDirty: boolean, translationDirty: boolean): boolean {
  return formDirty || translationDirty;
}

// ------------------------------------------------------------- tabs (keyboard)

/** Stable ids that tie a tab to its panel (aria-controls / aria-labelledby). */
export function translationTabId(baseId: string, code: TranslationLocale): string {
  return `${baseId}-tab-${code}`;
}

export function translationPanelId(baseId: string): string {
  return `${baseId}-panel`;
}

/**
 * Roving-tabindex keyboard model of the PT | EN | ES | FR tablist: arrows move (and wrap),
 * Home/End jump to the ends. Returns the locale to select and focus, or null for other keys.
 */
export function nextTabLocale(
  current: TranslationLocale,
  key: string,
  order: readonly TranslationLocale[] = TRANSLATION_LOCALES,
): TranslationLocale | null {
  const index = order.indexOf(current);
  if (index < 0) return null;
  switch (key) {
    case "ArrowRight":
    case "ArrowDown":
      return order[(index + 1) % order.length];
    case "ArrowLeft":
    case "ArrowUp":
      return order[(index - 1 + order.length) % order.length];
    case "Home":
      return order[0];
    case "End":
      return order[order.length - 1];
    default:
      return null;
  }
}

export const CONFIRM_OVERWRITE_MANUAL = "Substituir a tradução manual pela do DeepL?";

/** Sum of every locale's counts for the "needs attention" summary. */
export function attentionCount(counts: LocaleCounts): number {
  return counts.missing + counts.stale;
}

// ------------------------------------------------------------------------- API

const BASE = "/api/admin/translations";

/** Fired on window after any successful translation write, so list badges reload without F5. */
export const TRANSLATIONS_CHANGED_EVENT = "vh:translations-changed";

function notifyTranslationsChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(TRANSLATIONS_CHANGED_EVENT));
}

async function notifyAfter<T>(request: Promise<T>): Promise<T> {
  const result = await request;
  notifyTranslationsChanged();
  return result;
}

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
  limit?: number;
  offset?: number;
}): Promise<TranslationsOverview> {
  const query = new URLSearchParams();
  if (filters.area) query.set("area", filters.area);
  if (filters.locale) query.set("locale", filters.locale);
  if (filters.status) query.set("status", filters.status);
  query.set("limit", String(filters.limit ?? OVERVIEW_PAGE_SIZE));
  query.set("offset", String(filters.offset ?? 0));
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
  return notifyAfter(adminFetch(BASE, { method: "PUT", body: JSON.stringify(input) }));
}

export function generateTranslations(input: {
  entityType: ContentEntityType;
  entityId: string;
  field?: string;
  locale?: NonPtLocale;
  /** Only set after the admin confirmed it: replaces a manual translation with DeepL's. */
  overwriteManual?: boolean;
}): Promise<
  MutationTags & {
    generated: number;
    skipped: number;
    items: TranslationItem[];
    keptManual?: TranslationItem[];
  }
> {
  return notifyAfter(adminFetch(`${BASE}/generate`, { method: "POST", body: JSON.stringify(input) }));
}

export type ResetResult = MutationTags & { deleted: number; regenerated: boolean; message?: string };

/** Shown when the manual text was removed but DeepL did not answer. */
export const RESET_NOT_REGENERATED_MESSAGE =
  "Tradução manual removida. O DeepL não respondeu, a página mostra o texto em português até gerar de novo.";

/** «Repor automática»: remove the manual text and regenerate in one atomic request. */
export function resetTranslation(input: {
  entityType: ContentEntityType;
  entityId: string;
  field: string;
  locale: NonPtLocale;
}): Promise<ResetResult> {
  const query = new URLSearchParams({ ...input, regenerate: "true" });
  return notifyAfter(adminFetch(`${BASE}?${query}`, { method: "DELETE" }));
}

export function deleteManualTranslation(input: {
  entityType: ContentEntityType;
  entityId: string;
  field: string;
  locale: NonPtLocale;
}): Promise<MutationTags & { deleted: number }> {
  const query = new URLSearchParams(input);
  return notifyAfter(adminFetch(`${BASE}?${query}`, { method: "DELETE" }));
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

// ----------------------------------------------------- summary + bulk generate

export type LocaleSummaryStatus = "empty" | "missing" | "stale" | "complete";

export type EntityTranslationSummary = {
  en: LocaleSummaryStatus;
  es: LocaleSummaryStatus;
  fr: LocaleSummaryStatus;
  missingCount: number;
  staleCount: number;
};

export type TranslationsSummary = {
  entityType: ContentEntityType;
  items: Record<string, EntityTranslationSummary>;
};

export type GenerateMissingResult = {
  processedEntities: number;
  translatedFields: number;
  skippedManual: number;
  failedEntities: Array<{
    entityType: string;
    entityId: string;
    label: string;
    reason: string;
  }>;
  remainingEntities: number;
  tags: string[];
};

export function fetchTranslationSummary(entityType: ContentEntityType): Promise<TranslationsSummary> {
  const query = new URLSearchParams({ entityType });
  return adminFetch<TranslationsSummary>(`${BASE}/summary?${query}`);
}

export function generateMissingTranslations(params: {
  area?: TranslationArea;
  entityType?: ContentEntityType;
  locale?: NonPtLocale;
  limit?: number;
}): Promise<GenerateMissingResult> {
  return notifyAfter(
    adminFetch(`${BASE}/generate-missing`, {
      method: "POST",
      body: JSON.stringify(params),
    }),
  );
}

/** Plain pt-PT label for a locale glance status (badges / aria). */
export function localeSummaryLabel(status: LocaleSummaryStatus): string {
  switch (status) {
    case "complete":
      return "tradução completa";
    case "stale":
      return "tradução desatualizada";
    case "missing":
      return "tradução em falta";
    default:
      return "sem texto em português";
  }
}

/** Feedback after «Guardar e traduzir». */
export function saveAndTranslateSummary(generated: number): string {
  if (generated === 0) return "Guardado. As traduções já estavam atualizadas.";
  const n = generated === 1 ? "1 campo atualizado" : `${generated} campos atualizados`;
  return `Guardado e traduzido automaticamente (${n}).`;
}

export function saveButTranslateFailed(reason: string): string {
  return `Guardado em português, mas a tradução automática falhou: ${reason}.`;
}

/** Accessible summary of a bulk «Traduzir tudo em falta» run. */
export function bulkGenerateSummary(result: GenerateMissingResult): string {
  const fields =
    result.translatedFields === 1
      ? "1 campo traduzido"
      : `${result.translatedFields} campos traduzidos`;
  const items =
    result.processedEntities === 1
      ? "1 item processado"
      : `${result.processedEntities} itens processados`;
  const manual =
    result.skippedManual > 0
      ? ` ${result.skippedManual === 1 ? "1 tradução manual preservada." : `${result.skippedManual} traduções manuais preservadas.`}`
      : "";
  return `${fields} · ${items}.${manual}`.trim();
}
