import { createHash, randomUUID } from "node:crypto";
import { Injectable, Logger, OnModuleInit, ServiceUnavailableException } from "@nestjs/common";
import * as Sentry from "@sentry/nestjs";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import { TranslationCache } from "@vh/database";
import { DeepLClient, type TextResult } from "deepl-node";
import {
  DEEPL_TARGET,
  normalizeSource,
  parsePublicLocale,
  type PublicLocale,
} from "./public-locale";
import { needsMarkupProtection, protectMarkup, restoreMarkup } from "./deepl-markup";

export const DEEPL_NOT_CONFIGURED =
  "Tradução indisponível: configura DEEPL_API_KEY para usar o DeepL.";

export const DEEPL_FAILED = "Não foi possível traduzir neste momento. Tenta novamente.";

const CHUNK_CHARS = 5000;

/**
 * Total time a public request may spend waiting for DeepL. Past it the page renders the
 * Portuguese text; the translation is picked up on a later request (cache / stored row).
 */
export const PUBLIC_DEEPL_BUDGET_MS = 2500;

/** Admin generation (explicit button, background refresh): DeepL gets time and one retry. */
const ADMIN_DEEPL_OPTIONS = { maxRetries: 1, minTimeout: 8000 } as const;
/** Public render: no retries and the same ceiling as the budget. */
const PUBLIC_DEEPL_OPTIONS = { maxRetries: 0, minTimeout: PUBLIC_DEEPL_BUDGET_MS } as const;

type DeeplMode = "public" | "admin";

/**
 * Resolves with `work`, or with `onTimeout()` once `ms` pass (the work keeps running in the
 * background but its result is ignored by the caller). The timer never keeps Node alive.
 */
export async function withBudget<T>(
  work: Promise<T>,
  ms: number,
  onTimeout: () => T,
): Promise<{ value: T; timedOut: boolean }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<{ value: T; timedOut: boolean }>((resolve) => {
    timer = setTimeout(() => resolve({ value: onTimeout(), timedOut: true }), ms);
    timer.unref?.();
  });
  try {
    return await Promise.race([work.then((value) => ({ value, timedOut: false })), timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Warning line plus a Sentry breadcrumb for a public translation that fell back to Portuguese. */
export function noteDeeplFallback(logger: Logger, reason: string): void {
  logger.warn(`Tradução pública em português (${reason}).`);
  try {
    Sentry.addBreadcrumb({
      category: "deepl",
      level: "warning",
      message: `Tradução pública em português (${reason})`,
    });
  } catch {
    // Sentry is optional: never let observability break a render.
  }
}

/** Identifiers and contact fields that must never be sent to DeepL, even by mistake. */
const NEVER_TRANSLATE = new Set([
  "clubName",
  "fullName",
  "id",
  "slug",
  "href",
  "url",
  "email",
  "phone",
  "nif",
  "websiteUrl",
  "imageUrl",
  "logoUrl",
  "photoKey",
  "coverKey",
  "imageKey",
  "heroImageKey",
  "heroImagePosition",
  "heroImageMode",
  "logoKey",
  "faviconKey",
  "loginImageKey",
  "address",
  "associationAddress",
  "instagram",
  "whatsapp",
  "associationInstagram",
  "associationWhatsapp",
  "instagramUrl",
  "facebookUrl",
  "youtubeUrl",
  "mapEmbedUrl",
  "amountCents",
  "date",
  "createdAt",
  "updatedAt",
  "publishedAt",
  "eventDate",
  "memberNumber",
  "citizenCardNumber",
]);

export type TranslationResult = {
  texts: string[];
  /** False when DeepL is configured but at least one text could not be translated. */
  complete: boolean;
};

type CacheRow = {
  id: string;
  sourceHash: string;
  sourceLang: string;
  targetLang: string;
  sourceText: string;
  translatedText: string;
};

@Injectable()
export class TranslateService implements OnModuleInit {
  private readonly logger = new Logger(TranslateService.name);
  /** Admin / background client: long timeout, one retry. */
  private client: DeepLClient | null = null;
  /** Public render client: no retries, short timeout. */
  private publicClient: DeepLClient | null = null;

  constructor(
    @InjectRepository(TranslationCache)
    private readonly cache: Repository<TranslationCache>,
  ) {}

  onModuleInit() {
    const key = process.env.DEEPL_API_KEY?.trim() ?? "";
    if (!key) {
      this.logger.warn(
        "DEEPL_API_KEY em falta. O site público mantém o texto em português.",
      );
      this.client = null;
      this.publicClient = null;
      return;
    }
    this.client = new DeepLClient(key, { ...ADMIN_DEEPL_OPTIONS });
    this.publicClient = new DeepLClient(key, { ...PUBLIC_DEEPL_OPTIONS });
  }

  isConfigured(): boolean {
    return this.client != null;
  }

  /**
   * Public translation. Missing key, quota and DeepL errors return the Portuguese source.
   */
  async translateTexts(texts: string[], targetLocale: PublicLocale): Promise<string[]> {
    return (await this.translateTextsWithStatus(texts, targetLocale)).texts;
  }

  /**
   * Like translateTexts, plus `complete: false` when DeepL is configured but some text is
   * still Portuguese (outage, quota). Callers must not cache such a result for long.
   */
  async translateTextsWithStatus(
    texts: string[],
    targetLocale: PublicLocale,
  ): Promise<TranslationResult> {
    const fallback = (): TranslationResult => ({
      texts: texts.map((text) => (typeof text === "string" ? text : "")),
      complete: !this.isConfigured(),
    });
    try {
      // Public render: bounded wait, no retries. A slow DeepL never blocks the page.
      const { value, timedOut } = await withBudget(
        this.doTranslate(texts, targetLocale, false, true, "public", Date.now() + PUBLIC_DEEPL_BUDGET_MS),
        PUBLIC_DEEPL_BUDGET_MS,
        fallback,
      );
      if (timedOut) noteDeeplFallback(this.logger, "DeepL demorou demasiado");
      return value;
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      this.logger.warn(
        `Tradução pública ignorada (${error instanceof Error ? error.name : "erro"}).`,
      );
      return fallback();
    }
  }

  /**
   * Admin preview. Missing key is a 503; DeepL failures do not fall back silently.
   * Ad-hoc preview text is never written to TranslationCache (only public CMS copy is).
   */
  async translateForAdmin(texts: string[], targetLocale: PublicLocale): Promise<string[]> {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(DEEPL_NOT_CONFIGURED);
    }
    return (await this.doTranslate(texts, targetLocale, true, false)).texts;
  }

  /** Copy `fields` on a JSON-like value. Portuguese and empty payloads are returned as-is. */
  async localize<T>(value: T, rawLocale: unknown, fields: readonly string[]): Promise<T> {
    return (await this.localizeWithStatus(value, rawLocale, fields)).value;
  }

  /** localize, plus whether every requested text was translated (see translateTextsWithStatus). */
  async localizeWithStatus<T>(
    value: T,
    rawLocale: unknown,
    fields: readonly string[],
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
      return { value, complete: !this.isConfigured() };
    }
    const complete = await this.localizeInPlace(clone, locale, fields);
    return { value: clone, complete };
  }

  /**
   * Translate `fields` on a value the caller already owns (no clone). `covered` lists
   * keys handled elsewhere (entity translations) that must not be sent to DeepL again.
   * Resolves to false when DeepL is configured but some text stayed Portuguese.
   */
  async localizeInPlace(
    value: unknown,
    locale: PublicLocale,
    fields: readonly string[],
    covered?: WeakMap<object, Set<string>>,
  ): Promise<boolean> {
    if (locale === "pt" || value == null || fields.length === 0) return true;
    const slots: string[] = [];
    const writes: Array<(next: string) => void> = [];
    collectText(value, new Set(fields), slots, writes, null, covered);
    if (!slots.length) return true;
    const translated = await this.translateTextsWithStatus(slots, locale);
    translated.texts.forEach((text, index) => writes[index]?.(text));
    return translated.complete;
  }

  /**
   * Admin "Gerar com DeepL" for CMS entity fields. Missing key is a 503 and a partial or
   * failed DeepL answer is a 503 too, so Portuguese is never stored as a translation.
   * Results are also kept in TranslationCache like any public CMS text.
   */
  async translateForContent(texts: string[], targetLocale: PublicLocale): Promise<string[]> {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(DEEPL_NOT_CONFIGURED);
    }
    const result = await this.doTranslate(texts, targetLocale, true, true);
    if (!result.complete) throw new ServiceUnavailableException(DEEPL_FAILED);
    return result.texts;
  }

  private async doTranslate(
    texts: string[],
    targetLocale: PublicLocale,
    strict: boolean,
    persist: boolean,
    mode: DeeplMode = "admin",
    deadline?: number,
  ): Promise<TranslationResult> {
    const output = texts.map((text) => (typeof text === "string" ? text : ""));
    if (targetLocale === "pt" || output.length === 0) return { texts: output, complete: true };
    const targetLang = DEEPL_TARGET[targetLocale];

    const jobs: Array<{ index: number; normalized: string; hash: string }> = [];
    for (let index = 0; index < output.length; index += 1) {
      const normalized = normalizeSource(output[index]);
      if (!normalized) continue;
      jobs.push({ index, normalized, hash: sha256(normalized) });
    }
    if (!jobs.length) return { texts: output, complete: true };

    const cached = await this.lookup(
      [...new Set(jobs.map((job) => job.hash))],
      targetLang,
    );
    const misses = new Map<string, string>();
    for (const job of jobs) {
      if (!cached.has(job.hash)) misses.set(job.hash, job.normalized);
    }

    if (misses.size > 0) {
      const client = mode === "public" ? this.publicClient : this.client;
      if (!client) {
        if (strict) throw new ServiceUnavailableException(DEEPL_NOT_CONFIGURED);
      } else {
        try {
          const fresh = await this.callDeepl([...misses.entries()], targetLang, client, deadline);
          const rows: CacheRow[] = [];
          for (const [hash, source] of misses) {
            const translated = fresh.get(hash);
            if (!translated) continue;
            cached.set(hash, translated);
            rows.push({
              id: randomUUID(),
              sourceHash: hash,
              sourceLang: "pt",
              targetLang,
              sourceText: source,
              translatedText: translated,
            });
          }
          if (persist) await this.upsert(rows);
        } catch (error) {
          this.logger.warn(
            `DeepL falhou (${error instanceof Error ? error.name : "erro"}).`,
          );
          if (strict) throw new ServiceUnavailableException(DEEPL_FAILED);
        }
      }
    }

    let missing = 0;
    for (const job of jobs) {
      const hit = cached.get(job.hash);
      if (hit) output[job.index] = hit;
      else missing += 1;
    }
    // Without a key, Portuguese is the final answer; with one, a gap is temporary.
    return { texts: output, complete: missing === 0 || !this.client };
  }

  private async lookup(hashes: string[], targetLang: string): Promise<Map<string, string>> {
    const found = new Map<string, string>();
    try {
      for (let offset = 0; offset < hashes.length; offset += 500) {
        const slice = hashes.slice(offset, offset + 500);
        const rows = await this.cache.find({
          where: { targetLang, sourceHash: In(slice) },
          select: ["sourceHash", "translatedText"],
        });
        for (const row of rows) found.set(row.sourceHash, row.translatedText);
      }
    } catch (error) {
      this.logger.warn(
        `Cache de tradução indisponível (${error instanceof Error ? error.name : "erro"}).`,
      );
    }
    return found;
  }

  private async callDeepl(
    misses: Array<[string, string]>,
    targetLang: "en-GB" | "es" | "fr",
    client: DeepLClient,
    deadline?: number,
  ): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    // Plain sentences keep the simple request; text with links, code, HTML, emails or
    // prices goes through tag_handling=xml with those parts behind placeholders.
    const plain = misses.filter((entry) => !needsMarkupProtection(entry[1]));
    const marked = misses
      .filter((entry) => needsMarkupProtection(entry[1]))
      .map(([hash, source]) => ({ hash, ...protectMarkup(source) }));

    for (const chunk of chunkByChars(plain, CHUNK_CHARS)) {
      const list = await this.requestDeepl(client, chunk.map((entry) => entry[1]), targetLang, false, deadline);
      chunk.forEach((entry, index) => {
        const text = list[index]?.text;
        if (typeof text === "string" && text.length > 0) out.set(entry[0], text);
      });
    }

    const byHash = new Map(marked.map((item) => [item.hash, item]));
    for (const chunk of chunkByChars(marked.map((item) => [item.hash, item.xml]), CHUNK_CHARS)) {
      const list = await this.requestDeepl(client, chunk.map((entry) => entry[1]), targetLang, true, deadline);
      chunk.forEach((entry, index) => {
        const text = list[index]?.text;
        const item = byHash.get(entry[0]);
        if (!item || typeof text !== "string" || !text.length) return;
        const restored = restoreMarkup(text, item.tokens);
        if (restored) out.set(entry[0], restored);
        else this.logger.warn("DeepL alterou marcação protegida; mantido o texto em português.");
      });
    }
    return out;
  }

  private async requestDeepl(
    client: DeepLClient,
    texts: string[],
    targetLang: "en-GB" | "es" | "fr",
    xml: boolean,
    deadline?: number,
  ): Promise<TextResult[]> {
    // Public path: do not start another DeepL request once the render budget is spent.
    if (deadline !== undefined && Date.now() >= deadline) throw new Error("DeepLBudgetExceeded");
    const results = await client.translateText(
      texts,
      "pt",
      targetLang,
      xml ? { preserveFormatting: true, tagHandling: "xml" } : { preserveFormatting: true },
    );
    const list = (Array.isArray(results) ? results : [results]) as TextResult[];
    if (list.length !== texts.length) {
      throw new Error("DeepLLengthMismatch");
    }
    return list;
  }

  private async upsert(rows: CacheRow[]): Promise<void> {
    if (!rows.length) return;
    try {
      await this.cache
        .createQueryBuilder()
        .insert()
        .into(TranslationCache)
        .values(rows)
        .orIgnore()
        .execute();
    } catch (error) {
      this.logger.warn(
        `Não foi possível gravar a cache de tradução (${error instanceof Error ? error.name : "erro"}).`,
      );
    }
  }
}

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function chunkByChars(entries: Array<[string, string]>, maxChars: number): Array<Array<[string, string]>> {
  const chunks: Array<Array<[string, string]>> = [];
  let current: Array<[string, string]> = [];
  let size = 0;
  for (const entry of entries) {
    const length = entry[1].length;
    if (current.length > 0 && size + length > maxChars) {
      chunks.push(current);
      current = [];
      size = 0;
    }
    current.push(entry);
    size += length;
  }
  if (current.length) chunks.push(current);
  return chunks;
}

function collectText(
  node: unknown,
  fields: Set<string>,
  slots: string[],
  writes: Array<(next: string) => void>,
  parentKey: string | null = null,
  covered?: WeakMap<object, Set<string>>,
) {
  if (Array.isArray(node)) {
    for (const item of node) collectText(item, fields, slots, writes, parentKey, covered);
    return;
  }
  if (!node || typeof node !== "object" || node instanceof Date) return;
  for (const [key, value] of Object.entries(node)) {
    if (NEVER_TRANSLATE.has(key)) continue;
    if (covered?.get(node)?.has(key)) continue;
    const wanted = fields.has(key) || (parentKey != null && fields.has(`${parentKey}.${key}`));
    if (wanted && typeof value === "string") {
      slots.push(value);
      writes.push((next) => {
        (node as Record<string, unknown>)[key] = next;
      });
      continue;
    }
    if (
      key === "titles" &&
      fields.has("titles") &&
      Array.isArray(value) &&
      value.every((item) => typeof item === "string")
    ) {
      value.forEach((text, index) => {
        slots.push(text as string);
        writes.push((next) => {
          (value as string[])[index] = next;
        });
      });
      continue;
    }
    if (value && typeof value === "object") collectText(value, fields, slots, writes, key, covered);
  }
}
