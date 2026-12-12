import "reflect-metadata";
import { config as loadEnv } from "dotenv";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { DataSource } from "typeorm";
import { AssistantDocument, AssistantDocumentPage, createTypeOrmOptions } from "@vh/database";
import { AssistantDocumentsService } from "./assistant-documents.service";
import PDFDocument from "pdfkit";

for (const path of [
  resolve(process.cwd(), "../.env"),
  resolve(process.cwd(), "../database/.env"),
  resolve(process.cwd(), ".env"),
]) {
  if (existsSync(path)) loadEnv({ path });
}

const SOURCE_URL = process.env.DATABASE_URL ?? "";
const TEST_DB = "vh_assistant_docs_test";

function rewriteDatabase(url: string, dbName: string): string {
  const withDb = url.replace(/\/([^/?]+)(\?|$)/, `/${dbName}$2`);
  return withDb.replace(/@(localhost|::1)(?=[:/])/i, "@127.0.0.1");
}

async function canReachPostgres(): Promise<boolean> {
  if (!SOURCE_URL) return false;
  const probe = new DataSource({ type: "postgres", url: rewriteDatabase(SOURCE_URL, "postgres"), logging: false });
  try {
    await probe.initialize();
    await probe.destroy();
    return true;
  } catch {
    return false;
  }
}

function makePdf(pages: string[]): Promise<Buffer> {
  return new Promise((done) => {
    const doc = new PDFDocument({ autoFirstPage: false });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => done(Buffer.concat(chunks)));
    for (const text of pages) {
      doc.addPage();
      if (text) doc.text(text);
    }
    doc.end();
  });
}

/** «Documentos do assistente» on a fresh database: pages, Portuguese search, visibility. */
describe("Assistant documents against Postgres", () => {
  let admin: DataSource;
  let ds: DataSource;
  let service: AssistantDocumentsService;
  const stored = new Map<string, Buffer>();
  let n = 0;
  const media = {
    putAssistantDocument: vi.fn(async (b: Buffer) => {
      n += 1;
      const key = `assistant-docs/00000000-0000-4000-8000-${String(n).padStart(12, "0")}.pdf`;
      stored.set(key, b);
      return key;
    }),
    getAssistantDocument: vi.fn(async (k: string) => stored.get(k) ?? null),
    tryDeleteAssistantDocument: vi.fn(async (k: string) => void stored.delete(k)),
  };
  const audit = { record: vi.fn() };
  const actor = { id: "u1", role: "ADMIN" };
  let available = false;

  beforeAll(async () => {
    available = await canReachPostgres();
    if (!available) {
      if (process.env.CI || SOURCE_URL) {
        throw new Error(
          "Postgres inacessível: os testes dos documentos do assistente não podem ser ignorados quando DATABASE_URL ou CI estão definidos.",
        );
      }
      return;
    }
    admin = new DataSource({ type: "postgres", url: rewriteDatabase(SOURCE_URL, "postgres"), logging: false });
    await admin.initialize();
    await admin.query(`DROP DATABASE IF EXISTS "${TEST_DB}" WITH (FORCE)`);
    await admin.query(`CREATE DATABASE "${TEST_DB}"`);
    ds = new DataSource(
      createTypeOrmOptions({ url: rewriteDatabase(SOURCE_URL, TEST_DB), logging: false, migrationsRun: false }) as never,
    );
    await ds.initialize();
    await ds.runMigrations({ transaction: "each" });
    service = new AssistantDocumentsService(ds.getRepository(AssistantDocument), ds, media as never, audit as never);
  }, 180_000);

  afterAll(async () => {
    if (!available) return;
    await ds?.destroy();
    await admin.query(`DROP DATABASE IF EXISTS "${TEST_DB}" WITH (FORCE)`);
    await admin.destroy();
  }, 60_000);

  it("stores each page, searches in Portuguese and keeps internal documents away from the public", async () => {
    if (!available) return;
    const internal = await service.create(
      { buffer: await makePdf(["Introdução do clube.", "", "As quotas mensais pagam-se até ao dia 8 de cada mês."]), originalname: "C:\\docs\\regulamento.pdf" },
      { name: "  Regulamento   Interno ", visibility: "INTERNAL" },
      actor,
    );
    expect(internal).toMatchObject({ name: "Regulamento Interno", pageCount: 3, textPages: 2, fileName: "regulamento.pdf" });
    const pub = await service.create(
      { buffer: await makePdf(["Graduações: os exames de graduação são em junho e dezembro."]) },
      { name: "Guia do Atleta", visibility: "PUBLIC" },
      actor,
    );
    const pages = (await ds.query(`SELECT "pageNumber" FROM "AssistantDocumentPage" WHERE "documentId" = $1 ORDER BY 1`, [internal.id])) as Array<{ pageNumber: number }>;
    expect(pages.map((p) => p.pageNumber)).toEqual([1, 3]);

    // Stemming: «quota» finds «quotas», «graduação» finds «graduações»; any word may match.
    const quota = await service.search("Quando pago a quota?", "internal");
    expect(quota[0]).toMatchObject({ name: "Regulamento Interno", pageNumber: 3 });
    expect(quota[0]!.excerpt).toContain("quotas");
    expect(await service.search("quota mensal", "public")).toEqual([]);
    const grad = await service.search("graduação", "public");
    expect(grad).toHaveLength(1);
    expect(grad[0]).toMatchObject({ documentId: pub.id, pageNumber: 1 });
    expect(await service.search("o a de", "internal")).toEqual([]);
    expect(await service.search("   ", "internal")).toEqual([]);

    expect(await service.hasDocuments("public")).toBe(true);
    await expect(service.file(internal.id, "public")).rejects.toThrow("Documento não encontrado.");
    expect((await service.file(internal.id, "internal")).fileName).toBe("regulamento.pdf");
    expect((await service.file(pub.id, "public")).buffer.subarray(0, 5).toString()).toBe("%PDF-");

    // Turning a document internal hides it from the public at once.
    await service.update(pub.id, { visibility: "INTERNAL" }, actor);
    expect(await service.search("graduação", "public")).toEqual([]);
    expect(await service.hasDocuments("public")).toBe(false);
    expect(await service.search("graduação", "internal")).toHaveLength(1);
  });

  it("replaces the file and its text, and deletes the pages with the document", async () => {
    if (!available) return;
    const doc = await service.create(
      { buffer: await makePdf(["Horário de verão."]) },
      { name: "Avisos", visibility: "PUBLIC" },
      actor,
    );
    const firstKey = [...stored.keys()].at(-1)!;
    await service.replace(doc.id, { buffer: await makePdf(["Kimono obrigatório.", "Cinto da cor da graduação."]) }, actor);
    expect(stored.has(firstKey)).toBe(false);
    expect(await service.search("verão", "public")).toEqual([]);
    expect((await service.search("kimono", "public"))[0]).toMatchObject({ documentId: doc.id, pageNumber: 1 });

    await service.remove(doc.id, actor);
    const [{ count }] = (await ds.query(`SELECT count(*)::int AS count FROM "AssistantDocumentPage" WHERE "documentId" = $1`, [doc.id])) as Array<{ count: number }>;
    expect(count).toBe(0);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "ASSISTANT_DOCUMENT_DELETE", entityId: doc.id }));
  });

  it("removes the stored file when saving fails", async () => {
    if (!available) return;
    const before = stored.size;
    const broken = new AssistantDocumentsService(
      ds.getRepository(AssistantDocument),
      { transaction: async () => Promise.reject(new Error("db down")) } as never,
      media as never,
      audit as never,
    );
    await expect(
      broken.create({ buffer: await makePdf(["x y z"]) }, { name: "Falha", visibility: "PUBLIC" }, actor),
    ).rejects.toThrow("db down");
    expect(stored.size).toBe(before);
  });

  it("the page table and index are dropped by down and come back with up", async () => {
    if (!available) return;
    for (;;) {
      const [last] = (await ds.query(`SELECT "name" FROM "migrations" ORDER BY "id" DESC LIMIT 1`)) as Array<{ name: string }>;
      await ds.undoLastMigration({ transaction: "each" });
      if (!last || last.name === "AssistantDocuments1769700000000") break;
    }
    expect((await ds.query(`SELECT to_regclass('"AssistantDocumentPage"') AS t`))[0].t).toBeNull();
    await ds.runMigrations({ transaction: "each" });
    const idx = (await ds.query(
      `SELECT indexdef FROM pg_indexes WHERE indexname = 'AssistantDocumentPage_search_idx'`,
    )) as Array<{ indexdef: string }>;
    expect(idx[0]!.indexdef).toMatch(/gin/i);
    expect(ds.getRepository(AssistantDocumentPage)).toBeDefined();
  }, 60_000);
});
