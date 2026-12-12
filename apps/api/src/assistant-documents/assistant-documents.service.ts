import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { InjectDataSource, InjectRepository } from "@nestjs/typeorm";
import {
  ASSISTANT_DOCUMENT_VISIBILITIES,
  AssistantDocument,
  AssistantDocumentPage,
  type AssistantDocumentVisibility,
} from "@vh/database";
import { DataSource, In, type Repository } from "typeorm";
import { AuditService } from "../billing/audit.service";
import { MediaService } from "../media/media.service";
import {
  ASSISTANT_DOC_MAX_COUNT,
  ASSISTANT_DOC_NAME_MAX,
  ASSISTANT_DOC_SEARCH_LIMIT,
  DOC_FILE_UNAVAILABLE,
  DOC_NAME_REQUIRED,
  DOC_NOT_FOUND,
  DOC_TOO_MANY,
  DOC_VISIBILITY_INVALID,
} from "./assistant-documents.constants";
import type { DocumentAudience, DocumentHit } from "./document-search";
import { extractPdfPages } from "./pdf-text";

export type DocumentActor = { id: string; role: string };

export type UploadedPdf = { buffer: Buffer; originalname?: string; size?: number };

export type AssistantDocumentView = {
  id: string;
  name: string;
  visibility: AssistantDocumentVisibility;
  fileName: string;
  sizeBytes: number;
  pageCount: number;
  textPages: number;
  createdAt: string;
  updatedAt: string;
};

export function visibilitiesFor(audience: DocumentAudience): AssistantDocumentVisibility[] {
  return audience === "public" ? ["PUBLIC"] : [...ASSISTANT_DOCUMENT_VISIBILITIES];
}

export function cleanDocumentName(value: unknown): string {
  const name = typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, ASSISTANT_DOC_NAME_MAX) : "";
  if (!name) throw new BadRequestException(DOC_NAME_REQUIRED);
  return name;
}

export function parseVisibility(value: unknown): AssistantDocumentVisibility {
  if (typeof value === "string" && (ASSISTANT_DOCUMENT_VISIBILITIES as readonly string[]).includes(value)) {
    return value as AssistantDocumentVisibility;
  }
  throw new BadRequestException(DOC_VISIBILITY_INVALID);
}

/** Original file name for display: path stripped, safe characters, `.pdf`. */
export function displayFileName(value: string | undefined, fallback: string): string {
  const base = (value ?? "").split(/[\\/]/).pop() ?? "";
  const clean = base.replace(/[^\p{L}\p{N} ._()-]/gu, "").trim().slice(0, 120);
  const name = clean || fallback.replace(/[^\p{L}\p{N} ._()-]/gu, "").trim().slice(0, 100) || "documento";
  return /\.pdf$/i.test(name) ? name : `${name}.pdf`;
}

function toView(doc: AssistantDocument): AssistantDocumentView {
  return {
    id: doc.id,
    name: doc.name,
    visibility: doc.visibility,
    fileName: doc.fileName,
    sizeBytes: doc.sizeBytes,
    pageCount: doc.pageCount,
    textPages: doc.textPages,
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
  };
}

/** PDFs the assistants can search, with their text per page (Portuguese full-text search). */
@Injectable()
export class AssistantDocumentsService {
  private readonly logger = new Logger(AssistantDocumentsService.name);

  constructor(
    @InjectRepository(AssistantDocument) private readonly docs: Repository<AssistantDocument>,
    @InjectDataSource() @Inject(DataSource) private readonly dataSource: DataSource,
    @Inject(MediaService) private readonly media: MediaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async list(): Promise<AssistantDocumentView[]> {
    const rows = await this.docs.find({ order: { updatedAt: "DESC" } });
    return rows.map(toView);
  }

  async create(
    file: UploadedPdf | undefined,
    input: { name?: unknown; visibility?: unknown },
    actor: DocumentActor,
  ): Promise<AssistantDocumentView> {
    const visibility = parseVisibility(input.visibility);
    const name = cleanDocumentName(input.name);
    if ((await this.docs.count()) >= ASSISTANT_DOC_MAX_COUNT) throw new BadRequestException(DOC_TOO_MANY);
    const { pageCount, pages } = await extractPdfPages(file?.buffer);
    const buffer = file!.buffer;
    const storageKey = await this.media.putAssistantDocument(buffer);
    try {
      const saved = await this.dataSource.transaction(async (manager) => {
        const doc = await manager.getRepository(AssistantDocument).save(
          manager.getRepository(AssistantDocument).create({
            name,
            visibility,
            storageKey,
            fileName: displayFileName(file?.originalname, name),
            sizeBytes: buffer.length,
            pageCount,
            textPages: pages.filter(Boolean).length,
            uploadedByUserId: actor.id,
          }),
        );
        await this.savePages(manager.getRepository(AssistantDocumentPage), doc.id, pages);
        return doc;
      });
      await this.record(actor, "ASSISTANT_DOCUMENT_CREATE", saved, { pages: pageCount });
      return toView(saved);
    } catch (error) {
      await this.media.tryDeleteAssistantDocument(storageKey);
      throw error;
    }
  }

  async update(
    id: string,
    input: { name?: unknown; visibility?: unknown },
    actor: DocumentActor,
  ): Promise<AssistantDocumentView> {
    const doc = await this.find(id);
    const before = { name: doc.name, visibility: doc.visibility };
    if (input.name !== undefined) doc.name = cleanDocumentName(input.name);
    if (input.visibility !== undefined) doc.visibility = parseVisibility(input.visibility);
    const saved = await this.docs.save(doc);
    await this.record(actor, "ASSISTANT_DOCUMENT_UPDATE", saved, { before });
    return toView(saved);
  }

  /** New file for the same document: new text, new storage object, old object deleted. */
  async replace(id: string, file: UploadedPdf | undefined, actor: DocumentActor): Promise<AssistantDocumentView> {
    const doc = await this.find(id);
    const { pageCount, pages } = await extractPdfPages(file?.buffer);
    const buffer = file!.buffer;
    const oldKey = doc.storageKey;
    const storageKey = await this.media.putAssistantDocument(buffer);
    let saved: AssistantDocument;
    try {
      saved = await this.dataSource.transaction(async (manager) => {
        const pageRepo = manager.getRepository(AssistantDocumentPage);
        await pageRepo.delete({ documentId: doc.id });
        doc.storageKey = storageKey;
        doc.fileName = displayFileName(file?.originalname, doc.name);
        doc.sizeBytes = buffer.length;
        doc.pageCount = pageCount;
        doc.textPages = pages.filter(Boolean).length;
        const next = await manager.getRepository(AssistantDocument).save(doc);
        await this.savePages(pageRepo, doc.id, pages);
        return next;
      });
    } catch (error) {
      await this.media.tryDeleteAssistantDocument(storageKey);
      throw error;
    }
    await this.media.tryDeleteAssistantDocument(oldKey);
    await this.record(actor, "ASSISTANT_DOCUMENT_REPLACE", saved, { pages: pageCount });
    return toView(saved);
  }

  async remove(id: string, actor: DocumentActor): Promise<{ ok: true }> {
    const doc = await this.find(id);
    await this.docs.delete({ id: doc.id });
    await this.media.tryDeleteAssistantDocument(doc.storageKey);
    await this.record(actor, "ASSISTANT_DOCUMENT_DELETE", doc, {});
    return { ok: true };
  }

  /** The PDF bytes; for the public site only `PUBLIC` documents exist. */
  async file(id: string, audience: DocumentAudience): Promise<{ buffer: Buffer; fileName: string }> {
    const doc = await this.docs.findOneBy({ id, visibility: In(visibilitiesFor(audience)) });
    if (!doc) throw new NotFoundException(DOC_NOT_FOUND);
    const buffer = await this.media.getAssistantDocument(doc.storageKey);
    if (!buffer) throw new NotFoundException(DOC_FILE_UNAVAILABLE);
    return { buffer, fileName: doc.fileName };
  }

  /** True when the audience has at least one document with text (the tool is only offered then). */
  async hasDocuments(audience: DocumentAudience): Promise<boolean> {
    try {
      const count = await this.docs
        .createQueryBuilder("d")
        .where("d.visibility IN (:...v)", { v: visibilitiesFor(audience) })
        .andWhere("d.textPages > 0")
        .getCount();
      return count > 0;
    } catch (error) {
      this.logger.warn(`Documentos indisponíveis: ${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
  }

  /**
   * Portuguese full-text search over the pages the audience may read. Any word of the query
   * may match (OR of the stemmed words); pages are ranked by `ts_rank_cd`.
   */
  async search(query: string, audience: DocumentAudience, limit = ASSISTANT_DOC_SEARCH_LIMIT): Promise<DocumentHit[]> {
    if (!query.trim()) return [];
    const rows = (await this.dataSource.query(
      `WITH q AS (
         SELECT NULLIF(string_agg(quote_literal(lexeme), ' | '), '')::tsquery AS query
         FROM unnest(to_tsvector('portuguese'::regconfig, $1))
       ),
       hits AS (
         SELECT d."id" AS "documentId", d."name", p."pageNumber", p."content",
                ts_rank_cd(p."search", q.query) AS rank, q.query
         FROM q
         JOIN "AssistantDocumentPage" p ON p."search" @@ q.query
         JOIN "AssistantDocument" d ON d."id" = p."documentId"
         WHERE q.query IS NOT NULL AND d."visibility" = ANY($2::varchar[])
         ORDER BY rank DESC, d."name", p."pageNumber"
         LIMIT $3
       )
       SELECT "documentId", "name", "pageNumber", "content",
              ts_headline('portuguese'::regconfig, "content", query,
                'MaxFragments=3, MinWords=15, MaxWords=60, StartSel="", StopSel="", FragmentDelimiter=" … "') AS excerpt
       FROM hits
       ORDER BY rank DESC, "name", "pageNumber"`,
      [query, visibilitiesFor(audience), Math.max(1, Math.min(limit, 10))],
    )) as Array<{ documentId: string; name: string; pageNumber: number; content: string; excerpt: string | null }>;
    return rows.map((r) => ({ ...r, pageNumber: Number(r.pageNumber) }));
  }

  private async find(id: string): Promise<AssistantDocument> {
    const doc = await this.docs.findOneBy({ id });
    if (!doc) throw new NotFoundException(DOC_NOT_FOUND);
    return doc;
  }

  private async savePages(repo: Repository<AssistantDocumentPage>, documentId: string, pages: string[]) {
    const rows = pages
      .map((content, i) => ({ content, pageNumber: i + 1 }))
      .filter((p) => p.content.length > 0)
      .map((p) => repo.create({ documentId, pageNumber: p.pageNumber, content: p.content }));
    for (let i = 0; i < rows.length; i += 50) await repo.save(rows.slice(i, i + 50));
  }

  private async record(
    actor: DocumentActor,
    action: string,
    doc: AssistantDocument,
    extra: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.record({
        actorUserId: actor.id,
        actorRole: actor.role,
        action,
        entityType: "AssistantDocument",
        entityId: doc.id,
        metadata: { name: doc.name, visibility: doc.visibility, ...extra },
      });
    } catch (error) {
      this.logger.warn(`Falha ao gravar AuditLog do documento: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
