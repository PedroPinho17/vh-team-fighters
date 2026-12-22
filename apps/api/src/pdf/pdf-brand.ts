import PDFDocument from "pdfkit";
import { toPdfText } from "./pdf-text";
import { getBrandConfig } from "@vh/shared";

type PDFDocumentType = InstanceType<typeof PDFDocument>;

/** Shared brand palette for admin list PDFs and payment receipts. */
export const PDF_BRAND = {
  accent: "#DC2626",
  headerBg: "#18181B",
  headerFg: "#FFFFFF",
  zebra: "#F8FAFC",
  rule: "#E2E8F0",
  text: "#111111",
  muted: "#475569",
  summaryBg: "#F1F5F9",
  footer: "#64748B",
} as const;

export const DEFAULT_CLUB_NAME = getBrandConfig().clubName;

export type PdfClubBrand = {
  name?: string | null;
  address?: string | null;
  whatsapp?: string | null;
  instagram?: string | null;
  logo?: Buffer | null;
};

/** «8 de dezembro de 2026, 15:45» in Europe/Lisbon (always pt-PT for exports). */
export function lisbonPdfTimestamp(now = new Date()): string {
  return new Intl.DateTimeFormat("pt-PT", {
    timeZone: "Europe/Lisbon",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(now);
}

export function clubDisplayName(brand?: PdfClubBrand | null): string {
  const name = brand?.name?.trim();
  return name || DEFAULT_CLUB_NAME;
}

/** Draw optional emblem; returns whether an image was placed. Never throws. */
export function tryDrawLogo(
  doc: PDFDocumentType,
  logo: Buffer | null | undefined,
  x: number,
  y: number,
  size = 48,
): boolean {
  if (!logo || logo.length === 0) return false;
  try {
    doc.image(logo, x, y, { fit: [size, size] });
    return true;
  } catch {
    return false;
  }
}

/**
 * Branded report header: emblem + club name, document title, timestamp and filters,
 * then a thin accent rule. Returns the Y cursor below the rule.
 */
export function drawBrandedHeader(
  doc: PDFDocumentType,
  opts: {
    brand?: PdfClubBrand | null;
    title: string;
    generatedAt?: Date;
    filters?: string | null;
    left: number;
    right: number;
  },
): number {
  const left = opts.left;
  const usable = opts.right - opts.left;
  let y = doc.page.margins.top;
  const logoSize = 48;
  const drewLogo = tryDrawLogo(doc, opts.brand?.logo, left, y, logoSize);
  const textLeft = drewLogo ? left + logoSize + 12 : left;
  const textWidth = usable - (textLeft - left);

  doc
    .font("Helvetica-Bold")
    .fontSize(13)
    .fillColor(PDF_BRAND.text)
    .text(toPdfText(clubDisplayName(opts.brand)), textLeft, y, {
      width: textWidth,
      lineBreak: false,
    });
  y = Math.max(doc.y + 2, y + 16);

  doc
    .font("Helvetica-Bold")
    .fontSize(16)
    .fillColor(PDF_BRAND.text)
    .text(toPdfText(opts.title), textLeft, y, { width: textWidth });
  y = doc.y + 4;

  const stamp = `Gerado a ${lisbonPdfTimestamp(opts.generatedAt ?? new Date())} (hora de Lisboa)`;
  doc.font("Helvetica").fontSize(9).fillColor(PDF_BRAND.muted).text(toPdfText(stamp), textLeft, y, {
    width: textWidth,
  });
  y = doc.y + 2;

  const filters = opts.filters?.trim();
  if (filters) {
    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor(PDF_BRAND.muted)
      .text(toPdfText(filters), textLeft, y, { width: textWidth });
    y = doc.y + 2;
  }

  y = Math.max(y, drewLogo ? doc.page.margins.top + logoSize : y) + 10;
  doc
    .moveTo(left, y)
    .lineTo(opts.right, y)
    .lineWidth(1.5)
    .strokeColor(PDF_BRAND.accent)
    .stroke();
  doc.y = y + 12;
  return doc.y;
}

/** Club name + address on the left, «Página X de Y» on the right. */
export function drawBrandedFooter(
  doc: PDFDocumentType,
  opts: {
    brand?: PdfClubBrand | null;
    pageIndex: number;
    pageCount: number;
    left: number;
    right: number;
  },
): void {
  const margin = doc.page.margins.bottom;
  doc.page.margins.bottom = 0;
  const footerY = doc.page.height - Math.max(margin, 28) + 8;
  const width = opts.right - opts.left;
  const club = clubDisplayName(opts.brand);
  const address = opts.brand?.address?.trim();
  const leftText = toPdfText(address ? `${club} | ${address}` : club);

  doc.font("Helvetica").fontSize(8).fillColor(PDF_BRAND.footer);
  doc.text(leftText, opts.left, footerY, {
    width: width * 0.68,
    lineBreak: false,
    ellipsis: true,
  });
  doc.text(toPdfText(`Página ${opts.pageIndex} de ${opts.pageCount}`), opts.left + width * 0.68, footerY, {
    width: width * 0.32,
    align: "right",
    lineBreak: false,
  });
  doc.page.margins.bottom = margin;
}
