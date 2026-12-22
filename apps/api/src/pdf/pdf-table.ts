import PDFDocument from "pdfkit";
import {
  PDF_BRAND,
  drawBrandedFooter,
  drawBrandedHeader,
  type PdfClubBrand,
} from "./pdf-brand";
import { toPdfText } from "./pdf-text";
import { getBrandConfig } from "@vh/shared";

type PDFDocumentType = InstanceType<typeof PDFDocument>;

/** Column of a branded admin table PDF. */
export type PdfTableColumn<T> = {
  label: string;
  width: number;
  align?: "left" | "right";
  get: (row: T) => string;
};

export type BrandedTablePdfMeta<T> = {
  title: string;
  /** Applied filters / subtitle line under the timestamp. */
  filters?: string | null;
  generatedAt?: Date;
  brand?: PdfClubBrand | null;
  columns: Array<PdfTableColumn<T>>;
  /** Shaded summary bar under the table (totals, counts). */
  summary?: string | null;
  layout?: "portrait" | "landscape";
  emptyText?: string;
};

const HEADER_FONT_SIZE = 8.5;
const CELL_FONT_SIZE = 8;
const ROW_HEIGHT = 15;
const HEADER_PAD_Y = 6;
const CELL_PAD_X = 4;

/**
 * Branded landscape/portrait list export: club header, accent rule, charcoal
 * table header (sized so multi-word labels never collide with the first row),
 * zebra rows, shaded summary, and a footer with «Página X de Y» on every page.
 */
export function renderBrandedTablePdf<T>(
  rows: T[],
  meta: BrandedTablePdfMeta<T>,
): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 40,
      layout: meta.layout ?? "portrait",
      bufferPages: true,
      compress: false,
      info: { Title: toPdfText(meta.title), Author: toPdfText(getBrandConfig().clubName) },
    });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const left = doc.page.margins.left;
    const right = doc.page.width - doc.page.margins.right;
    const usable = right - left;

    drawBrandedHeader(doc, {
      brand: meta.brand,
      title: meta.title,
      generatedAt: meta.generatedAt,
      filters: meta.filters,
      left,
      right,
    });

    const columns = scaleColumns(meta.columns, usable);
    const headerHeight = measureHeaderHeight(doc, columns);

    const drawHeader = () => {
      const y = doc.y;
      doc.rect(left, y, usable, headerHeight).fill(PDF_BRAND.headerBg);
      let x = left;
      doc.font("Helvetica-Bold").fontSize(HEADER_FONT_SIZE).fillColor(PDF_BRAND.headerFg);
      for (const col of columns) {
        doc.text(toPdfText(col.label), x + CELL_PAD_X, y + HEADER_PAD_Y, {
          width: col.width - CELL_PAD_X * 2,
          align: col.align ?? "left",
          lineBreak: true,
        });
        x += col.width;
      }
      doc.y = y + headerHeight + 2;
    };

    drawHeader();
    // Room for the footer at the bottom of every page.
    const bottom = doc.page.height - doc.page.margins.bottom - 28;

    rows.forEach((row, index) => {
      if (doc.y + ROW_HEIGHT > bottom) {
        doc.addPage();
        drawBrandedHeader(doc, {
          brand: meta.brand,
          title: meta.title,
          generatedAt: meta.generatedAt,
          filters: meta.filters,
          left,
          right,
        });
        drawHeader();
      }
      const y = doc.y;
      if (index % 2 === 1) {
        doc.rect(left, y, usable, ROW_HEIGHT).fill(PDF_BRAND.zebra);
      }
      let x = left;
      doc.font("Helvetica").fontSize(CELL_FONT_SIZE).fillColor(PDF_BRAND.text);
      for (const col of columns) {
        doc.text(toPdfText(col.get(row)), x + CELL_PAD_X, y + 3.5, {
          width: col.width - CELL_PAD_X * 2,
          height: ROW_HEIGHT - 5,
          ellipsis: true,
          lineBreak: false,
          align: col.align ?? "left",
        });
        x += col.width;
      }
      doc
        .moveTo(left, y + ROW_HEIGHT)
        .lineTo(right, y + ROW_HEIGHT)
        .lineWidth(0.4)
        .strokeColor(PDF_BRAND.rule)
        .stroke();
      doc.y = y + ROW_HEIGHT;
    });

    if (!rows.length) {
      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor(PDF_BRAND.muted)
        .text(toPdfText(meta.emptyText ?? "Sem registos."), left, doc.y + 4);
    }

    if (meta.summary?.trim()) {
      const summaryH = 22;
      if (doc.y + summaryH + 4 > bottom) {
        doc.addPage();
        drawBrandedHeader(doc, {
          brand: meta.brand,
          title: meta.title,
          generatedAt: meta.generatedAt,
          filters: meta.filters,
          left,
          right,
        });
      }
      const y = doc.y + 8;
      doc.rect(left, y, usable, summaryH).fill(PDF_BRAND.summaryBg);
      doc
        .font("Helvetica-Bold")
        .fontSize(9.5)
        .fillColor(PDF_BRAND.text)
        .text(toPdfText(meta.summary), left + 8, y + 6, {
          width: usable - 16,
          lineBreak: false,
          ellipsis: true,
        });
      doc.y = y + summaryH;
    }

    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i += 1) {
      doc.switchToPage(i);
      drawBrandedFooter(doc, {
        brand: meta.brand,
        pageIndex: i - range.start + 1,
        pageCount: range.count,
        left,
        right,
      });
    }
    doc.end();
  });
}

/** Scale column widths so the table fills the printable width. */
function scaleColumns<T>(
  columns: Array<PdfTableColumn<T>>,
  usable: number,
): Array<PdfTableColumn<T>> {
  const total = columns.reduce((sum, col) => sum + col.width, 0);
  if (total <= 0) return columns;
  const factor = usable / total;
  return columns.map((col) => ({ ...col, width: col.width * factor }));
}

/** Header row height from the tallest wrapped label (+ padding). */
function measureHeaderHeight<T>(
  doc: PDFDocumentType,
  columns: Array<PdfTableColumn<T>>,
): number {
  doc.font("Helvetica-Bold").fontSize(HEADER_FONT_SIZE);
  let max = 12;
  for (const col of columns) {
    const h = doc.heightOfString(toPdfText(col.label), {
      width: Math.max(8, col.width - CELL_PAD_X * 2),
    });
    if (h > max) max = h;
  }
  return Math.ceil(max + HEADER_PAD_Y * 2);
}
