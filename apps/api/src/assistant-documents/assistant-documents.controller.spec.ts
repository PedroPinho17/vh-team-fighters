import { describe, expect, it, vi } from "vitest";
import { PayloadTooLargeException } from "@nestjs/common";
import { DOC_TOO_LARGE } from "./assistant-documents.constants";
import {
  AssistantDocumentsController,
  PdfTooLargeFilter,
  PublicAssistantDocumentsController,
  sendPdf,
} from "./assistant-documents.controller";

function res() {
  const headers: Record<string, string> = {};
  const r = {
    headers,
    setHeader: vi.fn((k: string, v: string) => {
      headers[k] = v;
    }),
    status: vi.fn(() => r),
    json: vi.fn(),
  };
  return r;
}

describe("AssistantDocumentsController", () => {
  const user = { id: "u1", role: "ADMIN" } as never;
  const documents = {
    list: vi.fn().mockResolvedValue([]),
    create: vi.fn(),
    update: vi.fn(),
    replace: vi.fn(),
    remove: vi.fn(),
    file: vi.fn().mockResolvedValue({ buffer: Buffer.from("%PDF-"), fileName: "Guia do Atleta.pdf" }),
  };

  it("passes the user as actor and the right audience", async () => {
    const c = new AssistantDocumentsController(documents as never);
    await c.list();
    const file = { buffer: Buffer.from("%PDF-") } as never;
    c.create(file, { name: "A", visibility: "PUBLIC" }, user);
    expect(documents.create).toHaveBeenCalledWith(file, { name: "A", visibility: "PUBLIC" }, { id: "u1", role: "ADMIN" });
    c.update("d1", { name: "B" }, user);
    c.replace("d1", file, user);
    c.remove("d1", { id: "u2" } as never);
    expect(documents.remove).toHaveBeenCalledWith("d1", { id: "u2", role: "NONE" });
    const r = res();
    await c.file("d1", r as never);
    expect(documents.file).toHaveBeenCalledWith("d1", "internal");
    expect(r.headers["Cache-Control"]).toBe("private, no-store");

    const p = new PublicAssistantDocumentsController(documents as never);
    const pr = res();
    await p.file("d2", pr as never);
    expect(documents.file).toHaveBeenLastCalledWith("d2", "public");
    expect(pr.headers["Cache-Control"]).toBe("public, max-age=300");
  });

  it("serves the PDF inline with a safe file name", () => {
    const r = res();
    sendPdf(r as never, { buffer: Buffer.from("%PDF-"), fileName: "Guia do Atleta.pdf" }, "no-store");
    expect(r.headers["Content-Type"]).toBe("application/pdf");
    expect(r.headers["Content-Disposition"]).toBe("inline; filename*=UTF-8''Guia%20do%20Atleta.pdf");
    expect(r.headers["X-Content-Type-Options"]).toBe("nosniff");
  });

  it("turns the upload size error into the pt-PT message", () => {
    const r = res();
    new PdfTooLargeFilter().catch(new PayloadTooLargeException(), { switchToHttp: () => ({ getResponse: () => r }) } as never);
    expect(r.status).toHaveBeenCalledWith(413);
    expect(r.json).toHaveBeenCalledWith({ statusCode: 413, message: DOC_TOO_LARGE });
  });
});
