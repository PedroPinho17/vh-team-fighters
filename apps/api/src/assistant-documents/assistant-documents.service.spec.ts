import { describe, expect, it, vi } from "vitest";
import {
  DOC_FILE_UNAVAILABLE,
  DOC_NAME_REQUIRED,
  DOC_NOT_FOUND,
  DOC_TOO_MANY,
  DOC_VISIBILITY_INVALID,
} from "./assistant-documents.constants";
import {
  AssistantDocumentsService,
  cleanDocumentName,
  displayFileName,
  parseVisibility,
  visibilitiesFor,
} from "./assistant-documents.service";

const DOC = {
  id: "d1",
  name: "Regulamento",
  visibility: "INTERNAL",
  storageKey: "assistant-docs/k.pdf",
  fileName: "r.pdf",
  sizeBytes: 10,
  pageCount: 1,
  textPages: 1,
  createdAt: new Date("2026-12-01T10:00:00Z"),
  updatedAt: new Date("2026-12-02T10:00:00Z"),
};

function build(over: { docs?: Record<string, unknown>; audit?: Record<string, unknown>; media?: Record<string, unknown> } = {}) {
  const docs = {
    find: vi.fn().mockResolvedValue([DOC]),
    findOneBy: vi.fn().mockResolvedValue({ ...DOC }),
    count: vi.fn().mockResolvedValue(0),
    save: vi.fn(async (d: unknown) => d),
    delete: vi.fn(),
    createQueryBuilder: vi.fn(),
    ...over.docs,
  };
  const media = {
    putAssistantDocument: vi.fn(),
    getAssistantDocument: vi.fn().mockResolvedValue(null),
    tryDeleteAssistantDocument: vi.fn(),
    ...over.media,
  };
  const audit = { record: vi.fn(), ...over.audit };
  const service = new AssistantDocumentsService(docs as never, {} as never, media as never, audit as never);
  return { service, docs, media, audit };
}

describe("AssistantDocumentsService (unit)", () => {
  const actor = { id: "u1", role: "ADMIN" };

  it("lists documents for the page", async () => {
    const { service } = build();
    expect(await service.list()).toEqual([
      expect.objectContaining({ id: "d1", name: "Regulamento", createdAt: "2026-12-01T10:00:00.000Z" }),
    ]);
  });

  it("validates name, visibility and the document limit before reading the file", async () => {
    const { service, media } = build({ docs: { count: vi.fn().mockResolvedValue(100) } });
    await expect(service.create(undefined, { name: "x", visibility: "SECRET" }, actor)).rejects.toThrow(DOC_VISIBILITY_INVALID);
    await expect(service.create(undefined, { name: "  ", visibility: "PUBLIC" }, actor)).rejects.toThrow(DOC_NAME_REQUIRED);
    await expect(service.create(undefined, { name: "Ok", visibility: "PUBLIC" }, actor)).rejects.toThrow(DOC_TOO_MANY);
    expect(media.putAssistantDocument).not.toHaveBeenCalled();
  });

  it("updates only what is sent and keeps going if the audit fails", async () => {
    const { service, docs } = build({ audit: { record: vi.fn().mockRejectedValue(new Error("x")) } });
    const out = await service.update("d1", { name: "Novo nome" }, actor);
    expect(out).toMatchObject({ name: "Novo nome", visibility: "INTERNAL" });
    expect(docs.save).toHaveBeenCalled();
    await expect(service.update("d1", { visibility: "nope" }, actor)).rejects.toThrow(DOC_VISIBILITY_INVALID);
  });

  it("answers not found and file unavailable in pt-PT", async () => {
    const missing = build({ docs: { findOneBy: vi.fn().mockResolvedValue(null) } });
    await expect(missing.service.remove("x", actor)).rejects.toThrow(DOC_NOT_FOUND);
    await expect(missing.service.replace("x", undefined, actor)).rejects.toThrow(DOC_NOT_FOUND);
    const { service } = build();
    await expect(service.file("d1", "internal")).rejects.toThrow(DOC_FILE_UNAVAILABLE);
  });

  it("offers no documents when the table cannot be read", async () => {
    const qb = { where: vi.fn().mockReturnThis(), andWhere: vi.fn().mockReturnThis(), getCount: vi.fn().mockRejectedValue(new Error("no table")) };
    const { service } = build({ docs: { createQueryBuilder: vi.fn().mockReturnValue(qb) } });
    expect(await service.hasDocuments("public")).toBe(false);
  });

  it("helpers: visibilities, names and file names", () => {
    expect(visibilitiesFor("public")).toEqual(["PUBLIC"]);
    expect(visibilitiesFor("internal")).toEqual(["PUBLIC", "INTERNAL"]);
    expect(cleanDocumentName("  a   b ")).toBe("a b");
    expect(() => cleanDocumentName(3)).toThrow(DOC_NAME_REQUIRED);
    expect(parseVisibility("PUBLIC")).toBe("PUBLIC");
    expect(displayFileName("/tmp/../Guia <x>.PDF", "n")).toBe("Guia x.PDF");
    expect(displayFileName(undefined, "Regulamento 2026")).toBe("Regulamento 2026.pdf");
    expect(displayFileName("***", "***")).toBe("documento.pdf");
  });
});
