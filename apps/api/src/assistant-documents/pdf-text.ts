import { BadRequestException } from "@nestjs/common";
import {
  ASSISTANT_DOC_MAX_BYTES,
  ASSISTANT_DOC_MAX_PAGES,
  ASSISTANT_DOC_PAGE_CHARS,
  DOC_ENCRYPTED,
  DOC_MISSING_FILE,
  DOC_NOT_PDF,
  DOC_TOO_LARGE,
  DOC_TOO_MANY_PAGES,
  DOC_UNREADABLE,
} from "./assistant-documents.constants";

const PDF_MAGIC = Buffer.from("%PDF-");

/** Text of a page as stored: no NUL bytes (Postgres refuses them), spaces collapsed, capped. */
export function cleanPageText(raw: string): string {
  return raw
    .replace(/\u0000/g, "")
    .replace(/[ \t\f\v\u00a0]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, ASSISTANT_DOC_PAGE_CHARS);
}

/** Server-side checks before parsing: present, size, `%PDF-` at the start. */
export function assertPdfBuffer(buffer: Buffer | undefined | null): Buffer {
  if (!buffer || buffer.length === 0) throw new BadRequestException(DOC_MISSING_FILE);
  if (buffer.length > ASSISTANT_DOC_MAX_BYTES) throw new BadRequestException(DOC_TOO_LARGE);
  if (!buffer.subarray(0, PDF_MAGIC.length).equals(PDF_MAGIC)) throw new BadRequestException(DOC_NOT_PDF);
  return buffer;
}

export type PdfPages = { pageCount: number; pages: string[] };

type UnpdfModule = {
  getDocumentProxy: (data: Uint8Array) => Promise<{ numPages: number; destroy?: () => Promise<void> }>;
  extractText: (pdf: unknown, opts: { mergePages: false }) => Promise<{ totalPages: number; text: string[] }>;
};

/** unpdf (MIT, pdf.js without workers) is ESM-only; Node 22 loads it from CommonJS. */
const UNPDF = "unpdf";
const loadUnpdf = async () => (await import(UNPDF)) as UnpdfModule;
let loader: () => Promise<UnpdfModule> = loadUnpdf;

/** Tests swap the PDF reader. */
export function setPdfReaderForTests(next: (() => Promise<UnpdfModule>) | null) {
  loader = next ?? loadUnpdf;
}

/** Checks the file and returns the text of each page (index 0 = page 1). */
export async function extractPdfPages(input: Buffer | undefined | null): Promise<PdfPages> {
  const buffer = assertPdfBuffer(input);
  const unpdf = await loader();
  let pdf: Awaited<ReturnType<UnpdfModule["getDocumentProxy"]>>;
  try {
    // pdf.js may detach the array it receives: give it a copy.
    pdf = await unpdf.getDocumentProxy(new Uint8Array(buffer));
  } catch (error) {
    if (error instanceof Error && /password/i.test(error.name + error.message)) {
      throw new BadRequestException(DOC_ENCRYPTED);
    }
    throw new BadRequestException(DOC_UNREADABLE);
  }
  try {
    if (pdf.numPages < 1) throw new BadRequestException(DOC_UNREADABLE);
    if (pdf.numPages > ASSISTANT_DOC_MAX_PAGES) throw new BadRequestException(DOC_TOO_MANY_PAGES);
    const { text } = await unpdf.extractText(pdf, { mergePages: false });
    return { pageCount: pdf.numPages, pages: Array.from({ length: pdf.numPages }, (_, i) => cleanPageText(text[i] ?? "")) };
  } catch (error) {
    if (error instanceof BadRequestException) throw error;
    throw new BadRequestException(DOC_UNREADABLE);
  } finally {
    await pdf.destroy?.().catch(() => undefined);
  }
}
