import { afterEach, describe, expect, it } from "vitest";
import PDFDocument from "pdfkit";
import { BadRequestException } from "@nestjs/common";
import {
  ASSISTANT_DOC_MAX_BYTES,
  ASSISTANT_DOC_PAGE_CHARS,
  DOC_ENCRYPTED,
  DOC_MISSING_FILE,
  DOC_NOT_PDF,
  DOC_TOO_LARGE,
  DOC_TOO_MANY_PAGES,
  DOC_UNREADABLE,
} from "./assistant-documents.constants";
import { assertPdfBuffer, cleanPageText, extractPdfPages, setPdfReaderForTests } from "./pdf-text";

function makePdf(pages: string[]): Promise<Buffer> {
  return new Promise((resolve) => {
    const doc = new PDFDocument({ autoFirstPage: false });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    for (const text of pages) {
      doc.addPage();
      if (text) doc.text(text);
    }
    doc.end();
  });
}

describe("pdf-text", () => {
  afterEach(() => setPdfReaderForTests(null));

  it("reads the text of each page, keeping empty pages in place", async () => {
    const pdf = await makePdf(["Regulamento: as quotas pagam-se até dia 8.", "", "Graduações em junho."]);
    const out = await extractPdfPages(pdf);
    expect(out.pageCount).toBe(3);
    expect(out.pages[0]).toContain("quotas pagam-se até dia 8");
    expect(out.pages[1]).toBe("");
    expect(out.pages[2]).toContain("Graduações em junho");
  });

  it("checks presence, size and the PDF signature on the server", () => {
    expect(() => assertPdfBuffer(undefined)).toThrow(DOC_MISSING_FILE);
    expect(() => assertPdfBuffer(Buffer.alloc(0))).toThrow(DOC_MISSING_FILE);
    expect(() => assertPdfBuffer(Buffer.from("<html>not a pdf</html>"))).toThrow(DOC_NOT_PDF);
    const big = Buffer.alloc(ASSISTANT_DOC_MAX_BYTES + 1);
    big.write("%PDF-");
    expect(() => assertPdfBuffer(big)).toThrow(DOC_TOO_LARGE);
  });

  it("refuses a file that starts like a PDF but cannot be read", async () => {
    await expect(extractPdfPages(Buffer.from("%PDF-1.4\ngarbage"))).rejects.toThrow(DOC_UNREADABLE);
  });

  it("explains protected PDFs and too many pages", async () => {
    const pdf = Buffer.from("%PDF-1.7 x");
    setPdfReaderForTests(async () => ({
      getDocumentProxy: async () => {
        const e = new Error("No password given");
        e.name = "PasswordException";
        throw e;
      },
      extractText: async () => ({ totalPages: 0, text: [] }),
    }));
    await expect(extractPdfPages(pdf)).rejects.toThrow(DOC_ENCRYPTED);

    setPdfReaderForTests(async () => ({
      getDocumentProxy: async () => ({ numPages: 301, destroy: async () => undefined }),
      extractText: async () => ({ totalPages: 301, text: [] }),
    }));
    await expect(extractPdfPages(pdf)).rejects.toThrow(DOC_TOO_MANY_PAGES);

    setPdfReaderForTests(async () => ({
      getDocumentProxy: async () => ({ numPages: 0 }),
      extractText: async () => ({ totalPages: 0, text: [] }),
    }));
    await expect(extractPdfPages(pdf)).rejects.toThrow(DOC_UNREADABLE);

    setPdfReaderForTests(async () => ({
      getDocumentProxy: async () => ({ numPages: 1 }),
      extractText: async () => {
        throw new TypeError("boom");
      },
    }));
    await expect(extractPdfPages(pdf)).rejects.toBeInstanceOf(BadRequestException);
  });

  it("cleans page text for storage", () => {
    expect(cleanPageText("  a\u0000b \t c \n\n\n\n d  ")).toBe("ab c\n\nd");
    expect(cleanPageText("x".repeat(ASSISTANT_DOC_PAGE_CHARS + 50))).toHaveLength(ASSISTANT_DOC_PAGE_CHARS);
  });
});
