import { randomUUID } from "node:crypto";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import { ContentTranslation } from "@vh/database";
import { normalizeSourceText } from "@vh/shared";
import { parsePublicLocale, type PublicLocale } from "../translate/public-locale";
import {
  PUBLIC_DEEPL_BUDGET_MS,
  TranslateService,
  noteDeeplFallback,
  withBudget,
} from "../translate/translate.service";
import { hashSourceText } from "./content-hash";
import { collectContentSlots, type ContentSlot } from "./public-entity-map";
import { staleRefreshQuery, type StaleUpdate } from "./stale-refresh-query";

const rowKey = (entityType: string, entityId: string, field: string) =>
  `${entityType}\u0000${entityId}\u0000${field}`;

type StoredRow = Pick<
  ContentTranslation,
  "id" | "entityType" | "entityId" | "field" | "value" | "source" | "sourceHash"
>;

/**
 * Applies stored CMS translations to a public payload, per entity and field.
 *
 * Precedence for a non-Portuguese locale:
 *   1. manual override (even if the Portuguese changed since: the admin sees it as
 *      "desatualizada" and decides)
 *   2. DeepL row whose sourceHash still matches the current Portuguese
 *   3. live DeepL (through TranslateService / TranslationCache), stored as a deepl row.
 *      Bounded by PUBLIC_DEEPL_BUDGET_MS and without retries: a slow DeepL must never
 *      hold the page, the field just stays in Portuguese for this request
 *   4. the Portuguese text
 * Texts without an entity (schedule, navigation labels, association hours) keep going
 * through the legacy text-based translation.
 *
 * Rows found by (3) are stored in the background (fire and forget): the response never
 * waits for the database.
 */
@Injectable()
export class ContentTranslationResolver {
  private readonly logger = new Logger(ContentTranslationResolver.name);

  constructor(
    @InjectRepository(ContentTranslation)
    private readonly rows: Repository<ContentTranslation>,
    @Inject(TranslateService) private readonly translate: TranslateService,
  ) {}

  /** Copy of `value` with entity translations applied, plus whether nothing is missing. */
  async localize<T>(
    value: T,
    path: string,
    rawLocale: unknown,
    legacyFields: readonly string[],
  ): Promise<{ value: T; complete: boolean }> {
    const locale = parsePublicLocale(rawLocale);
    if (locale === "pt" || value == null) return { value, complete: true };
    let clone: T;
    try {
      clone = structuredClone(value);
    } catch (error) {
      this.logger.warn(
        `Tradução pública ignorada (${error instanceof Error ? error.name : "erro"}).`,
      );
      return { value, complete: !this.translate.isConfigured() };
    }

    const { slots, covered } = collectContentSlots(path, clone);
    // The two walkers touch disjoint texts, so they share one budget instead of adding up.
    const [complete, legacyComplete] = await Promise.all([
      slots.length ? this.applySlots(slots, locale) : Promise.resolve(true),
      this.translate.localizeInPlace(clone, locale, legacyFields, covered),
    ]);
    return { value: clone, complete: complete && legacyComplete };
  }

  private async applySlots(slots: ContentSlot[], locale: PublicLocale): Promise<boolean> {
    const stored = await this.loadRows(slots, locale);
    const live: Array<{ slot: ContentSlot; hash: string; staleRowId: string | null }> = [];

    for (const slot of slots) {
      const hash = hashSourceText(slot.pt);
      const row = stored.get(rowKey(slot.entityType, slot.entityId, slot.field));
      if (row?.source === "manual" && row.value) {
        slot.write(row.value);
      } else if (row?.source === "deepl" && row.sourceHash === hash && row.value) {
        slot.write(row.value);
      } else {
        live.push({ slot, hash, staleRowId: row?.source === "deepl" ? row.id : null });
      }
    }
    if (!live.length) return true;

    const sources = live.map((item) => item.slot.pt);
    const configured = this.translate.isConfigured();
    let result: { texts: string[]; complete: boolean };
    try {
      const bounded = await withBudget(
        this.translate.translateTextsWithStatus(sources, locale),
        PUBLIC_DEEPL_BUDGET_MS,
        () => ({ texts: [...sources], complete: !configured }),
      );
      result = bounded.value;
      if (bounded.timedOut) noteDeeplFallback(this.logger, "DeepL demorou demasiado");
    } catch (error) {
      noteDeeplFallback(this.logger, error instanceof Error ? error.name : "erro");
      result = { texts: [...sources], complete: !configured };
    }
    const inserts: Array<Record<string, unknown>> = [];
    const updates: StaleUpdate[] = [];

    live.forEach((item, index) => {
      const text = result.texts[index];
      if (typeof text !== "string" || !text) return;
      item.slot.write(text);
      // Never store Portuguese as a translation: only persist what DeepL really answered.
      const translated =
        configured && (result.complete || normalizeSourceText(text) !== normalizeSourceText(item.slot.pt));
      if (!translated) return;
      if (item.staleRowId) {
        updates.push({ id: item.staleRowId, value: text, sourceHash: item.hash });
      } else {
        inserts.push({
          id: randomUUID(),
          entityType: item.slot.entityType,
          entityId: item.slot.entityId,
          field: item.slot.field,
          locale,
          value: text,
          source: "deepl",
          sourceHash: item.hash,
          updatedBy: null,
        });
      }
    });

    // Fire and forget: persist() never rejects and the response must not wait for Postgres.
    if (inserts.length || updates.length) void this.persist(inserts, updates);
    return result.complete;
  }

  private async loadRows(
    slots: ContentSlot[],
    locale: PublicLocale,
  ): Promise<Map<string, StoredRow>> {
    const byType = new Map<string, Set<string>>();
    for (const slot of slots) {
      const ids = byType.get(slot.entityType) ?? new Set<string>();
      ids.add(slot.entityId);
      byType.set(slot.entityType, ids);
    }
    const found = new Map<string, StoredRow>();
    try {
      for (const [entityType, ids] of byType) {
        const rows = await this.rows.find({
          where: { entityType, entityId: In([...ids]), locale },
        });
        for (const row of rows) found.set(rowKey(row.entityType, row.entityId, row.field), row);
      }
    } catch (error) {
      this.logger.warn(
        `Traduções de conteúdo indisponíveis (${error instanceof Error ? error.name : "erro"}).`,
      );
    }
    return found;
  }

  /** Never rejects: a failed write only costs a retranslation on a later request. */
  private async persist(
    inserts: Array<Record<string, unknown>>,
    updates: StaleUpdate[],
  ): Promise<void> {
    try {
      if (inserts.length) {
        await this.rows
          .createQueryBuilder()
          .insert()
          .into(ContentTranslation)
          .values(inserts)
          .orIgnore()
          .execute();
      }
      if (updates.length) await this.rows.query(...staleRefreshQuery(updates));
    } catch (error) {
      this.logger.warn(
        `Não foi possível gravar traduções de conteúdo (${error instanceof Error ? error.name : "erro"}).`,
      );
    }
  }
}
