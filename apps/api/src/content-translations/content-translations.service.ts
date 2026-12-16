import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { InjectDataSource, InjectRepository } from "@nestjs/typeorm";
import type { Queue } from "bullmq";
import type { DataSource, EntityTarget, FindOptionsWhere, ObjectLiteral } from "typeorm";
import { Repository } from "typeorm";
import {
  AssociationPost,
  ContentTranslation,
  CustomPage,
  Event,
  FaqItem,
  GalleryAlbum,
  GalleryItem,
  HistoryMilestone,
  Modality,
  NavItem,
  PageContent,
  Person,
  PersonCredential,
  PersonMilestone,
  PersonRole,
  Plan,
  Post,
  SiteHome,
  SiteSettings,
} from "@vh/database";
import {
  HISTORY_PAGE_KEY,
  PUBLIC_LOCALES_NON_PT,
  TRANSLATABLE_FIELDS,
  TRANSLATION_AREAS,
  areaOfEntityType,
  extractCustomPageBlockFields,
  isKnownField,
  ptFieldText,
  translatableEntityTypes,
  translationStatus,
  type ContentEntityType,
  type NonPtLocale,
  type PageBlock,
  type TranslationArea,
  type TranslationSource,
  type TranslationStatus,
} from "@vh/shared";
import {
  PUBLIC_ASSOCIACAO_CACHE_KEY,
  PUBLIC_CUSTOM_PAGES_CACHE_KEY,
  PUBLIC_HISTORY_CACHE_KEY,
  PUBLIC_HOME_CACHE_KEY,
  PUBLIC_NAV_CACHE_KEY,
  PUBLIC_SITE_CONTENT_CACHE_KEY,
} from "../common/cache-keys";
import { addReplacingTerminalJob } from "../common/queue-job";
import { cacheDel } from "../common/redis-cache";
import { RedisService } from "../redis/redis.service";
import { TranslateService } from "../translate/translate.service";
import { hashSourceText } from "./content-hash";
import {
  CONTENT_TRANSLATION_REFRESH_QUEUE,
  REFRESH_JOB_OPTIONS,
  refreshJobId,
  type ContentTranslationRefreshJob,
} from "./content-translation-refresh.constants";
import { staleRefreshQuery } from "./stale-refresh-query";
import {
  GENERATE_MISSING_DEFAULT_LIMIT,
  GENERATE_MISSING_MAX_LIMIT,
  OVERVIEW_PAGE_SIZE,
  type DeleteTranslationQueryDto,
  type GenerateMissingTranslationsDto,
  type GenerateTranslationsDto,
  type UpsertTranslationDto,
} from "./content-translations.dto";
import { DEEPL_NOT_CONFIGURED } from "../translate/translate.service";

export const ENTITY_NOT_FOUND = "Conteúdo não encontrado.";
export const NO_TRANSLATABLE_FIELDS = "Este tipo de conteúdo não tem textos traduzíveis.";
export const EMPTY_TRANSLATION =
  "Escreve a tradução ou usa «Repor automática» para voltar ao texto do DeepL.";
export const EMPTY_SOURCE =
  "Escreve primeiro o texto em português; só depois pode ser traduzido.";
export const RESET_NOT_REGENERATED =
  "Tradução manual removida. O DeepL não respondeu, a página mostra o texto em português até gerar de novo.";

/** One (field, locale) cell of an entity's translations. */
export type TranslationItem = {
  entityType: ContentEntityType;
  entityId: string;
  field: string;
  locale: NonPtLocale;
  value: string;
  source: TranslationSource | null;
  status: TranslationStatus;
  sourceHash: string | null;
  updatedAt: Date | null;
  updatedBy: string | null;
};

export type EntityTranslations = {
  entityType: ContentEntityType;
  entityId: string;
  label: string;
  /** Current Portuguese text per field ("" when empty). */
  pt: Record<string, string>;
  /** Friendly pt-PT labels for dynamic fields (e.g. custom_page block keys). */
  fieldLabels?: Record<string, string>;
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

/** Per-locale glance status for admin list badges. */
export type LocaleSummaryStatus = "empty" | "missing" | "stale" | "complete";

export type EntityTranslationSummary = {
  en: LocaleSummaryStatus;
  es: LocaleSummaryStatus;
  fr: LocaleSummaryStatus;
  /** Non-empty PT fields × locales that are still missing a translation. */
  missingCount: number;
  /** Non-empty PT fields × locales that are stale (PT changed since translation). */
  staleCount: number;
};

export type TranslationsSummary = {
  entityType: ContentEntityType;
  items: Record<string, EntityTranslationSummary>;
};

export type GenerateMissingFailedEntity = {
  entityType: string;
  entityId: string;
  label: string;
  reason: string;
};

export type GenerateMissingResult = {
  processedEntities: number;
  translatedFields: number;
  skippedManual: number;
  failedEntities: GenerateMissingFailedEntity[];
  remainingEntities: number;
  tags: string[];
};

export type MutationResult<T> = T & { tags: string[] };

/** Aggregate field statuses into one locale badge status. */
export function computeLocaleSummaryStatus(
  statuses: readonly TranslationStatus[],
): LocaleSummaryStatus {
  if (statuses.length === 0) return "empty";
  if (statuses.some((status) => status === "missing")) return "missing";
  if (statuses.some((status) => status === "stale")) return "stale";
  return "complete";
}

type LoadedEntity = {
  id: string;
  label: string;
  values: Record<string, string>;
  /** Ordered field keys (static registry + dynamic block slots). */
  fields: readonly string[];
  fieldLabels: Record<string, string>;
};

/** Columns besides the translatable ones that labelOf() / block extraction reads. */
const LABEL_COLUMNS: Partial<Record<ContentEntityType, readonly string[]>> = {
  page_content: ["key"],
  history_page: ["key"],
  person: ["name"],
  person_milestone: ["title"],
  person_credential: ["title"],
  gallery_item: ["imageKey"],
  nav_item: ["key"],
  custom_page: ["slug", "blocks"],
};

/** The overview only needs the id, the Portuguese text and the label of each entity. */
function listColumns(type: ContentEntityType): string[] {
  return [...new Set(["id", ...TRANSLATABLE_FIELDS[type], ...(LABEL_COLUMNS[type] ?? [])])];
}

const ENTITY_TARGETS: Partial<Record<ContentEntityType, EntityTarget<ObjectLiteral>>> = {
  site_home: SiteHome,
  site_settings: SiteSettings,
  page_content: PageContent,
  history_page: PageContent,
  modality: Modality,
  person: Person,
  person_milestone: PersonMilestone,
  person_credential: PersonCredential,
  event: Event,
  post: Post,
  faq_item: FaqItem,
  plan: Plan,
  association_post: AssociationPost,
  history_milestone: HistoryMilestone,
  gallery_item: GalleryItem,
  gallery_album: GalleryAlbum,
  nav_item: NavItem,
  custom_page: CustomPage,
};

/** Public entities only show published / active rows, so the overview ignores drafts. */
const LIST_WHERE: Partial<Record<ContentEntityType, FindOptionsWhere<ObjectLiteral>>> = {
  modality: { published: true },
  person: { published: true },
  event: { published: true },
  post: { published: true },
  faq_item: { published: true },
  gallery_item: { published: true },
  association_post: { published: true },
  nav_item: { visible: true },
  plan: { active: true, isPublic: true },
  custom_page: { status: "PUBLISHED" },
};

/**
 * Redis snapshots and web cache tags affected by an entity type. Public Redis caches hold
 * the Portuguese payload (translation happens after them), so dropping them is only a
 * freshness measure; the tags are what the web app revalidates.
 */
const CACHE_MAP: Record<ContentEntityType, { keys: string[]; tags: string[] }> = {
  site_home: { keys: [PUBLIC_HOME_CACHE_KEY], tags: ["site-home"] },
  // Also /historia: «Quem lidera o clube» copy is stored on SiteSettings.
  site_settings: {
    keys: [PUBLIC_SITE_CONTENT_CACHE_KEY, PUBLIC_ASSOCIACAO_CACHE_KEY, PUBLIC_HISTORY_CACHE_KEY],
    tags: ["site-settings", "history"],
  },
  page_content: { keys: [PUBLIC_SITE_CONTENT_CACHE_KEY], tags: ["pages"] },
  modality: { keys: [PUBLIC_SITE_CONTENT_CACHE_KEY], tags: ["modalities"] },
  person: {
    keys: ["all", PersonRole.FIGHTER, PersonRole.COACH].map((role) => `public:people:${role}`),
    tags: ["people"],
  },
  person_milestone: {
    keys: ["all", PersonRole.FIGHTER, PersonRole.COACH].map((role) => `public:people:${role}`),
    tags: ["people"],
  },
  person_credential: {
    keys: ["all", PersonRole.FIGHTER, PersonRole.COACH].map((role) => `public:people:${role}`),
    tags: ["people"],
  },
  event: { keys: ["public:events"], tags: ["events"] },
  post: { keys: ["public:posts"], tags: ["posts"] },
  faq_item: { keys: [PUBLIC_SITE_CONTENT_CACHE_KEY], tags: ["faq"] },
  plan: { keys: [], tags: ["plans"] },
  sponsor: { keys: [], tags: ["sponsors"] },
  association_post: { keys: [PUBLIC_ASSOCIACAO_CACHE_KEY], tags: ["associacao"] },
  history_milestone: { keys: [PUBLIC_HISTORY_CACHE_KEY], tags: ["history"] },
  // The history page is a PageContent too: the pages bundle (site-content) lists it.
  history_page: {
    keys: [PUBLIC_HISTORY_CACHE_KEY, PUBLIC_SITE_CONTENT_CACHE_KEY],
    tags: ["history", "pages"],
  },
  contact_settings: { keys: [], tags: ["contact"] },
  gallery_item: { keys: ["public:gallery"], tags: ["gallery"] },
  // Album names ride inside each photo of the public gallery payload.
  gallery_album: { keys: ["public:gallery"], tags: ["gallery"] },
  nav_item: { keys: [PUBLIC_NAV_CACHE_KEY], tags: ["nav"] },
  custom_page: {
    keys: [PUBLIC_CUSTOM_PAGES_CACHE_KEY, PUBLIC_NAV_CACHE_KEY],
    tags: ["pages", "nav"],
  },
};

function emptyCounts(): LocaleCounts {
  return { missing: 0, deepl: 0, manual: 0, stale: 0 };
}

const cellKey = (entityId: string, field: string, locale: string) =>
  `${entityId}\u0000${field}\u0000${locale}`;

function labelOf(type: ContentEntityType, row: Record<string, unknown>): string {
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  switch (type) {
    case "site_home":
      return "Página inicial";
    case "site_settings":
      return "Definições do site";
    case "page_content":
    case "history_page":
    case "event":
    case "post":
    case "association_post":
    case "history_milestone":
    case "person_milestone":
    case "person_credential":
    case "custom_page":
      return text(row.title) || text(row.key) || text(row.slug) || "(sem título)";
    case "faq_item": {
      const question = text(row.question);
      return question.length > 80 ? `${question.slice(0, 77)}...` : question || "(sem pergunta)";
    }
    case "gallery_item":
      return text(row.alt) || text(row.imageKey) || "Foto";
    case "gallery_album":
      return text(row.name) || "(sem nome)";
    case "nav_item":
      return text(row.label) || text(row.key) || "(sem etiqueta)";
    default:
      return text(row.name) || "(sem nome)";
  }
}

@Injectable()
export class ContentTranslationsService {
  private readonly logger = new Logger(ContentTranslationsService.name);

  constructor(
    @InjectRepository(ContentTranslation)
    private readonly rows: Repository<ContentTranslation>,
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(TranslateService) private readonly translate: TranslateService,
    @Inject(RedisService) private readonly redis: RedisService,
    @InjectQueue(CONTENT_TRANSLATION_REFRESH_QUEUE)
    private readonly refreshQueue: Queue<ContentTranslationRefreshJob>,
  ) {}

  isDeeplConfigured(): boolean {
    return this.translate.isConfigured();
  }

  // ---------------------------------------------------------------- source entities

  private repoFor(type: ContentEntityType): Repository<ObjectLiteral> {
    const target = ENTITY_TARGETS[type];
    if (!target || TRANSLATABLE_FIELDS[type].length === 0) {
      throw new BadRequestException(NO_TRANSLATABLE_FIELDS);
    }
    return this.dataSource.getRepository(target);
  }

  private toLoaded(type: ContentEntityType, row: Record<string, unknown>, id?: string): LoadedEntity {
    const values: Record<string, string> = {};
    const fields: string[] = [...TRANSLATABLE_FIELDS[type]];
    const fieldLabels: Record<string, string> = {};
    for (const field of TRANSLATABLE_FIELDS[type]) values[field] = ptFieldText(row[field]);

    if (type === "custom_page") {
      const blocks = Array.isArray(row.blocks) ? (row.blocks as PageBlock[]) : [];
      for (const slot of extractCustomPageBlockFields(blocks)) {
        values[slot.field] = slot.pt;
        fields.push(slot.field);
        fieldLabels[slot.field] = slot.labelPt;
      }
    }

    return {
      id: id ?? String(row.id),
      label: labelOf(type, row),
      values,
      fields,
      fieldLabels,
    };
  }

  /** The entity with its current Portuguese text, or null when it does not exist. */
  async loadEntity(type: ContentEntityType, entityId: string): Promise<LoadedEntity | null> {
    const repo = this.repoFor(type);
    if (type === "history_page") {
      const page = await repo.findOneBy({ key: HISTORY_PAGE_KEY });
      if (!page || (entityId !== HISTORY_PAGE_KEY && entityId !== page.id)) return null;
      return this.toLoaded(type, page, HISTORY_PAGE_KEY);
    }
    const row = await repo.findOneBy({ id: entityId });
    if (!row) return null;
    // The history page has its own entity type; never address it as a generic page.
    if (type === "page_content" && row.key === HISTORY_PAGE_KEY) return null;
    return this.toLoaded(type, row);
  }

  private async requireEntity(type: ContentEntityType, entityId: string): Promise<LoadedEntity> {
    const entity = await this.loadEntity(type, entityId);
    if (!entity) throw new NotFoundException(ENTITY_NOT_FOUND);
    return entity;
  }

  /** Current Portuguese text of one field. */
  async getPtValue(type: ContentEntityType, entityId: string, field: string): Promise<string> {
    const entity = await this.requireEntity(type, entityId);
    return entity.values[field] ?? "";
  }

  /**
   * @param options.includeDrafts when true, skips the public published/active filters so
   * admin list badges and bulk translate cover every editable row.
   */
  private async listEntities(
    type: ContentEntityType,
    options: { includeDrafts?: boolean } = {},
  ): Promise<LoadedEntity[]> {
    const repo = this.repoFor(type);
    const select = listColumns(type) as never;
    if (type === "site_home" || type === "site_settings") {
      const rows = await repo.find({ select, order: { createdAt: "ASC" }, take: 1 });
      return rows.map((row) => this.toLoaded(type, row));
    }
    if (type === "history_page") {
      const page = await repo.findOne({ select, where: { key: HISTORY_PAGE_KEY } });
      return page ? [this.toLoaded(type, page, HISTORY_PAGE_KEY)] : [];
    }
    const where = options.includeDrafts ? undefined : LIST_WHERE[type];
    const rows = await repo.find(where ? { select, where } : { select });
    return rows
      .filter((row) => !(type === "page_content" && row.key === HISTORY_PAGE_KEY))
      .map((row) => this.toLoaded(type, row));
  }

  // ----------------------------------------------------------------------- reading

  private buildItems(
    type: ContentEntityType,
    entity: LoadedEntity,
    rows: ContentTranslation[],
  ): TranslationItem[] {
    const byCell = new Map(rows.map((row) => [cellKey(entity.id, row.field, row.locale), row]));
    const items: TranslationItem[] = [];
    for (const field of entity.fields) {
      const hash = hashSourceText(entity.values[field] ?? "");
      for (const locale of PUBLIC_LOCALES_NON_PT) {
        const row = byCell.get(cellKey(entity.id, field, locale));
        items.push({
          entityType: type,
          entityId: entity.id,
          field,
          locale,
          value: row?.value ?? "",
          source: row?.source ?? null,
          status: translationStatus(row, hash),
          sourceHash: row?.sourceHash ?? null,
          updatedAt: row?.updatedAt ?? null,
          updatedBy: row?.updatedBy ?? null,
        });
      }
    }
    return items;
  }

  /** Stored rows of an entity plus the computed status of every field and language. */
  async listByEntity(type: ContentEntityType, entityId: string): Promise<EntityTranslations> {
    const entity = await this.requireEntity(type, entityId);
    const rows = await this.rows.find({ where: { entityType: type, entityId: entity.id } });
    return {
      entityType: type,
      entityId: entity.id,
      label: entity.label,
      pt: entity.values,
      ...(Object.keys(entity.fieldLabels).length > 0 ? { fieldLabels: entity.fieldLabels } : {}),
      items: this.buildItems(type, entity, rows),
    };
  }

  /**
   * Per-entity EN/ES/FR glance status for admin list badges. One entity query + one
   * ContentTranslation query (no N+1). Includes drafts so unpublished rows get badges too.
   */
  async summarizeEntityType(entityType: ContentEntityType): Promise<TranslationsSummary> {
    if (TRANSLATABLE_FIELDS[entityType].length === 0) {
      return { entityType, items: {} };
    }
    const entities = await this.listEntities(entityType, { includeDrafts: true });
    if (!entities.length) return { entityType, items: {} };

    const stored = await this.rows.find({
      select: ["entityId", "field", "locale", "source", "sourceHash"],
      where: { entityType },
    });
    const byCell = new Map(stored.map((row) => [cellKey(row.entityId, row.field, row.locale), row]));
    const items: Record<string, EntityTranslationSummary> = {};

    for (const entity of entities) {
      let missingCount = 0;
      let staleCount = 0;
      const perLocale: Record<NonPtLocale, LocaleSummaryStatus> = {
        en: "empty",
        es: "empty",
        fr: "empty",
      };
      for (const locale of PUBLIC_LOCALES_NON_PT) {
        const statuses: TranslationStatus[] = [];
        for (const field of entity.fields) {
          const pt = entity.values[field] ?? "";
          if (!pt.trim()) continue;
          const status = translationStatus(
            byCell.get(cellKey(entity.id, field, locale)),
            hashSourceText(pt),
          );
          statuses.push(status);
          if (status === "missing") missingCount += 1;
          else if (status === "stale") staleCount += 1;
        }
        perLocale[locale] = computeLocaleSummaryStatus(statuses);
      }
      items[entity.id] = { ...perLocale, missingCount, staleCount };
    }

    return { entityType, items };
  }

  /**
   * Bulk "Traduzir tudo em falta": up to `limit` entities with missing/stale automatic
   * fields. Manual overrides are never replaced (`overwriteManual: false`). Each entity is
   * saved as it succeeds so a later failure keeps earlier progress.
   */
  async generateMissing(
    dto: GenerateMissingTranslationsDto,
    userId: string | null,
  ): Promise<GenerateMissingResult> {
    if (!this.translate.isConfigured()) {
      throw new ServiceUnavailableException(DEEPL_NOT_CONFIGURED);
    }

    const limit = Math.min(
      Math.max(dto.limit ?? GENERATE_MISSING_DEFAULT_LIMIT, 1),
      GENERATE_MISSING_MAX_LIMIT,
    );
    const types = this.typesForMissingFilters(dto);
    const locales: readonly NonPtLocale[] = dto.locale ? [dto.locale] : PUBLIC_LOCALES_NON_PT;
    const candidates: Array<{ type: ContentEntityType; entity: LoadedEntity }> = [];

    for (const type of types) {
      if (TRANSLATABLE_FIELDS[type].length === 0) continue;
      const entities = await this.listEntities(type, { includeDrafts: true });
      if (!entities.length) continue;
      const stored = await this.rows.find({
        select: ["entityId", "field", "locale", "source", "sourceHash"],
        where: { entityType: type },
      });
      const byCell = new Map(stored.map((row) => [cellKey(row.entityId, row.field, row.locale), row]));
      for (const entity of entities) {
        if (this.entityNeedsAutoTranslate(type, entity, byCell, locales)) {
          candidates.push({ type, entity });
        }
      }
    }

    const batch = candidates.slice(0, limit);
    const remainingEntities = Math.max(0, candidates.length - batch.length);
    let translatedFields = 0;
    let skippedManual = 0;
    const failedEntities: GenerateMissingFailedEntity[] = [];
    const tagSet = new Set<string>();

    for (const { type, entity } of batch) {
      try {
        const result = await this.generate(
          {
            entityType: type,
            entityId: entity.id,
            locale: dto.locale,
            overwriteManual: false,
          },
          userId,
        );
        translatedFields += result.generated;
        skippedManual += result.keptManual.length;
        for (const tag of result.tags) tagSet.add(tag);
      } catch (error) {
        failedEntities.push({
          entityType: type,
          entityId: entity.id,
          label: entity.label,
          reason: error instanceof Error ? error.message : "Falha na tradução automática.",
        });
      }
    }

    return {
      processedEntities: batch.length,
      translatedFields,
      skippedManual,
      failedEntities,
      remainingEntities,
      tags: [...tagSet],
    };
  }

  private typesForMissingFilters(dto: GenerateMissingTranslationsDto): ContentEntityType[] {
    if (dto.entityType) {
      if (dto.area) {
        const areaTypes = TRANSLATION_AREAS[dto.area].entityTypes as readonly ContentEntityType[];
        return areaTypes.includes(dto.entityType) ? [dto.entityType] : [];
      }
      return [dto.entityType];
    }
    if (dto.area) return [...TRANSLATION_AREAS[dto.area].entityTypes];
    return translatableEntityTypes();
  }

  /** True when at least one non-empty PT field is missing or has a stale non-manual translation. */
  private entityNeedsAutoTranslate(
    _type: ContentEntityType,
    entity: LoadedEntity,
    byCell: Map<string, Pick<ContentTranslation, "source" | "sourceHash">>,
    locales: readonly NonPtLocale[],
  ): boolean {
    for (const field of entity.fields) {
      const pt = entity.values[field] ?? "";
      if (!pt.trim()) continue;
      const hash = hashSourceText(pt);
      for (const locale of locales) {
        const row = byCell.get(cellKey(entity.id, field, locale));
        const status = translationStatus(row, hash);
        if (status === "missing") return true;
        if (status === "stale" && row?.source !== "manual") return true;
      }
    }
    return false;
  }

  /** Every (entity, field, language) with Portuguese text and its status, for /admin/traducoes. */
  async listStaleMissing(filters: {
    area?: TranslationArea;
    locale?: NonPtLocale;
    status?: TranslationStatus;
    limit?: number;
    offset?: number;
  }): Promise<TranslationsOverview> {
    const limit = filters.limit ?? OVERVIEW_PAGE_SIZE;
    const offset = filters.offset ?? 0;
    const types = filters.area
      ? [...TRANSLATION_AREAS[filters.area].entityTypes]
      : translatableEntityTypes();
    const counts: Record<NonPtLocale, LocaleCounts> = {
      en: emptyCounts(),
      es: emptyCounts(),
      fr: emptyCounts(),
    };
    const all: OverviewItem[] = [];

    for (const type of types) {
      const entities = await this.listEntities(type as ContentEntityType);
      if (!entities.length) continue;
      const stored = await this.rows.find({
        select: ["entityId", "field", "locale", "source", "sourceHash"],
        where: { entityType: type },
      });
      const byCell = new Map(stored.map((row) => [cellKey(row.entityId, row.field, row.locale), row]));
      for (const entity of entities) {
        for (const field of entity.fields) {
          const pt = entity.values[field] ?? "";
          if (!pt.trim()) continue;
          const hash = hashSourceText(pt);
          for (const locale of PUBLIC_LOCALES_NON_PT) {
            const status = translationStatus(byCell.get(cellKey(entity.id, field, locale)), hash);
            counts[locale][status] += 1;
            all.push({
              area: areaOfEntityType(type as ContentEntityType),
              entityType: type as ContentEntityType,
              entityId: entity.id,
              label: entity.label,
              field,
              locale,
              status,
            });
          }
        }
      }
    }

    const filtered = all.filter(
      (item) =>
        (!filters.locale || item.locale === filters.locale) &&
        (!filters.status || item.status === filters.status),
    );
    return {
      counts,
      total: filtered.length,
      limit,
      offset,
      items: filtered.slice(offset, offset + limit),
    };
  }

  // ---------------------------------------------------------------------- writing

  /** Manual override: wins over DeepL and is stamped with the current Portuguese hash. */
  async upsertManual(
    dto: UpsertTranslationDto,
    userId: string | null,
  ): Promise<MutationResult<{ item: TranslationItem }>> {
    const value = dto.value.trim();
    if (!value) throw new BadRequestException(EMPTY_TRANSLATION);
    const entity = await this.requireEntity(dto.entityType, dto.entityId);
    const pt = entity.values[dto.field] ?? "";
    if (!pt.trim()) throw new BadRequestException(EMPTY_SOURCE);

    const key = {
      entityType: dto.entityType,
      entityId: entity.id,
      field: dto.field,
      locale: dto.locale,
    };
    const existing = await this.rows.findOneBy(key);
    const row = Object.assign(existing ?? this.rows.create(key), {
      value,
      source: "manual" as const,
      sourceHash: hashSourceText(pt),
      updatedBy: userId,
    });
    const saved = await this.rows.save(row);
    const tags = await this.invalidateCachesFor(dto.entityType);
    return { item: this.itemOf(dto.entityType, entity, saved), tags };
  }

  /**
   * Removes the manual override (and, when asked, the DeepL row too) so the field goes
   * back to the automatic translation.
   */
  async deleteOverride(
    query: DeleteTranslationQueryDto,
    options: { includeDeepl?: boolean } = {},
  ): Promise<MutationResult<{ deleted: number }>> {
    const entity = await this.requireEntity(query.entityType, query.entityId);
    const where: FindOptionsWhere<ContentTranslation> = {
      entityType: query.entityType,
      entityId: entity.id,
      field: query.field,
      locale: query.locale,
    };
    if (!options.includeDeepl) where.source = "manual";
    const result = await this.rows.delete(where);
    const tags = await this.invalidateCachesFor(query.entityType);
    return { deleted: result.affected ?? 0, tags };
  }

  /**
   * "Remove the manual override and fetch DeepL again" in one call. The manual row is
   * deleted first; when DeepL cannot answer the field simply falls back to the Portuguese
   * text and `regenerated` is false (never an error: the removal already happened).
   */
  async resetToAutomatic(
    query: DeleteTranslationQueryDto,
    userId: string | null,
  ): Promise<MutationResult<{ deleted: number; regenerated: boolean; message?: string }>> {
    const removed = await this.deleteOverride(query);
    try {
      const generated = await this.generate(
        {
          entityType: query.entityType,
          entityId: query.entityId,
          field: query.field,
          locale: query.locale,
        },
        userId,
      );
      if (generated.generated > 0) {
        return {
          deleted: removed.deleted,
          regenerated: true,
          tags: [...new Set([...removed.tags, ...generated.tags])],
        };
      }
    } catch (error) {
      this.logger.warn(
        `Repor automática sem DeepL (${error instanceof Error ? error.name : "erro"}).`,
      );
    }
    return {
      deleted: removed.deleted,
      regenerated: false,
      message: RESET_NOT_REGENERATED,
      tags: removed.tags,
    };
  }

  /**
   * "Gerar com DeepL". A manual override is NEVER replaced unless `overwriteManual` is true
   * (the user confirmed it); a stale manual row is kept and returned in `keptManual` so the
   * UI can flag it. With a field: always refreshes that field. Without one: only fields that
   * are empty or have an out-of-date DeepL text.
   */
  async generate(
    dto: GenerateTranslationsDto,
    userId: string | null,
  ): Promise<
    MutationResult<{
      generated: number;
      skipped: number;
      items: TranslationItem[];
      keptManual: TranslationItem[];
    }>
  > {
    const entity = await this.requireEntity(dto.entityType, dto.entityId);
    const fields = dto.field ? [dto.field] : [...entity.fields];
    const locales: readonly NonPtLocale[] = dto.locale ? [dto.locale] : PUBLIC_LOCALES_NON_PT;
    const stored = await this.rows.find({
      where: { entityType: dto.entityType, entityId: entity.id },
    });
    const byCell = new Map(stored.map((row) => [cellKey(entity.id, row.field, row.locale), row]));

    let skipped = 0;
    const keptManual: TranslationItem[] = [];
    const jobs = new Map<NonPtLocale, Array<{ field: string; pt: string; hash: string }>>();
    for (const field of fields) {
      const pt = entity.values[field] ?? "";
      if (!pt.trim()) continue;
      const hash = hashSourceText(pt);
      for (const locale of locales) {
        const row = byCell.get(cellKey(entity.id, field, locale));
        const fresh = row?.sourceHash === hash;
        const manual = row?.source === "manual";
        const keep = manual
          ? dto.overwriteManual !== true
          : dto.field
            ? false
            : row != null && fresh;
        if (keep) {
          skipped += 1;
          if (row && manual) keptManual.push(this.itemOf(dto.entityType, entity, row));
          continue;
        }
        const list = jobs.get(locale) ?? [];
        list.push({ field, pt, hash });
        jobs.set(locale, list);
      }
    }

    const toSave: ContentTranslation[] = [];
    for (const [locale, list] of jobs) {
      const texts = await this.translate.translateForContent(
        list.map((job) => job.pt),
        locale,
      );
      list.forEach((job, index) => {
        const key = {
          entityType: dto.entityType,
          entityId: entity.id,
          field: job.field,
          locale,
        };
        const existing = byCell.get(cellKey(entity.id, job.field, locale));
        toSave.push(
          Object.assign(existing ?? this.rows.create(key), {
            value: texts[index],
            source: "deepl" as const,
            sourceHash: job.hash,
            updatedBy: userId,
          }),
        );
      });
    }

    const saved = toSave.length ? await this.rows.save(toSave) : [];
    const tags = saved.length ? await this.invalidateCachesFor(dto.entityType) : [];
    return {
      generated: saved.length,
      skipped,
      items: saved.map((row) => this.itemOf(dto.entityType, entity, row)),
      keptManual,
      tags,
    };
  }

  // ------------------------------------------------------------ orphans and refresh

  /**
   * Drops every translation of a deleted entity. Called AFTER the entity was removed, so a
   * failed removal keeps its translations. Best effort: a failure here only leaves
   * unreachable rows behind and must not turn a successful delete into an error.
   */
  async deleteForEntity(type: ContentEntityType, entityId: string): Promise<number> {
    let deleted = 0;
    try {
      const result = await this.rows.delete({ entityType: type, entityId });
      deleted = result.affected ?? 0;
    } catch (error) {
      this.logger.warn(
        `Traduções órfãs de ${type} não removidas (${error instanceof Error ? error.name : "erro"}).`,
      );
      return 0;
    }
    if (deleted > 0) await this.invalidateCachesFor(type);
    return deleted;
  }

  /**
   * After custom page blocks change, drop ContentTranslation rows whose `b:…` field is no
   * longer present in the page. Best effort: never throws into the page save path.
   */
  async deleteOrphanCustomPageBlockFields(
    entityId: string,
    activeFields: readonly string[],
  ): Promise<number> {
    const keep = new Set(activeFields);
    let deleted = 0;
    try {
      const rows = await this.rows.find({
        select: ["id", "field"],
        where: { entityType: "custom_page", entityId },
      });
      const orphanIds = rows
        .filter((row) => row.field.startsWith("b:") && !keep.has(row.field))
        .map((row) => row.id);
      if (orphanIds.length === 0) return 0;
      const result = await this.rows.delete(orphanIds);
      deleted = result.affected ?? orphanIds.length;
    } catch (error) {
      this.logger.warn(
        `Traduções órfãs de blocos não removidas (${error instanceof Error ? error.name : "erro"}).`,
      );
      return 0;
    }
    if (deleted > 0) await this.invalidateCachesFor("custom_page");
    return deleted;
  }

  /**
   * Queues a background job that retranslates the stale DeepL rows of an entity after its
   * Portuguese text was saved (manual rows are never touched). Deduplicated per entity;
   * skipped without a DeepL key. Never throws: a Redis outage must not fail the save.
   */
  async enqueueStaleDeeplRefresh(type: ContentEntityType, entityId: string): Promise<boolean> {
    if (!this.translate.isConfigured() || TRANSLATABLE_FIELDS[type].length === 0) return false;
    try {
      await addReplacingTerminalJob(
        this.refreshQueue,
        "refresh",
        { entityType: type, entityId },
        { ...REFRESH_JOB_OPTIONS, jobId: refreshJobId(type, entityId) },
      );
      return true;
    } catch (error) {
      this.logger.warn(
        `Atualização de traduções não agendada (${error instanceof Error ? error.name : "erro"}).`,
      );
      return false;
    }
  }

  /**
   * Job body: retranslates the DeepL rows whose Portuguese changed (admin timeout and
   * retries). Manual rows are not selected, and the UPDATE only matches `source = deepl`,
   * so an override saved while the job ran survives. A failed language is retried by
   * BullMQ after the others were stored.
   */
  async refreshStaleDeepl(type: ContentEntityType, entityId: string): Promise<{ refreshed: number }> {
    if (!this.translate.isConfigured()) return { refreshed: 0 };
    const entity = await this.loadEntity(type, entityId);
    if (!entity) return { refreshed: 0 };
    const deeplRows = await this.rows.find({
      where: { entityType: type, entityId: entity.id, source: "deepl" },
    });

    const byLocale = new Map<NonPtLocale, Array<{ row: ContentTranslation; pt: string; hash: string }>>();
    for (const row of deeplRows) {
      const pt = entity.values[row.field] ?? "";
      if (!pt.trim() || !isKnownField(type, row.field)) continue;
      const hash = hashSourceText(pt);
      if (row.sourceHash === hash) continue;
      const locale = row.locale as NonPtLocale;
      const list = byLocale.get(locale) ?? [];
      list.push({ row, pt, hash });
      byLocale.set(locale, list);
    }

    let refreshed = 0;
    let failure: unknown = null;
    for (const [locale, list] of byLocale) {
      try {
        const texts = await this.translate.translateForContent(
          list.map((job) => job.pt),
          locale,
        );
        const updates = list.map((job, index) => ({
          id: job.row.id,
          value: texts[index],
          sourceHash: job.hash,
        }));
        await this.rows.query(...staleRefreshQuery(updates));
        refreshed += updates.length;
      } catch (error) {
        failure = error;
      }
    }
    if (refreshed > 0) await this.invalidateCachesFor(type);
    if (failure) throw failure;
    return { refreshed };
  }

  private itemOf(
    type: ContentEntityType,
    entity: LoadedEntity,
    row: ContentTranslation,
  ): TranslationItem {
    return {
      entityType: type,
      entityId: entity.id,
      field: row.field,
      locale: row.locale as NonPtLocale,
      value: row.value,
      source: row.source,
      status: translationStatus(row, hashSourceText(entity.values[row.field] ?? "")),
      sourceHash: row.sourceHash,
      updatedAt: row.updatedAt ?? null,
      updatedBy: row.updatedBy ?? null,
    };
  }

  // ----------------------------------------------------------------------- caches

  /**
   * Drops the Redis snapshots of the public payloads that include this entity type
   * (best effort) and returns the web cache tags to revalidate.
   */
  async invalidateCachesFor(type: ContentEntityType): Promise<string[]> {
    const { keys, tags } = CACHE_MAP[type];
    if (keys.length) await cacheDel(this.redis, this.logger, ...keys);
    return [...tags];
  }
}
