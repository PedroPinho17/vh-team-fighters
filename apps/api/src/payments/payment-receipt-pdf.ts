import { createHash } from "crypto";
import PDFDocument from "pdfkit";
import { ChargeKind, PaymentMethod } from "@vh/database";
import { getFormat, periodLabelPt, getBrandConfig } from "@vh/shared";
import { PDF_BRAND, tryDrawLogo } from "../pdf/pdf-brand";
import { toPdfText } from "../pdf/pdf-text";

const pt = getFormat("pt");

export const RECEIPT_DISCLAIMER =
  "Documento interno de comprovativo de pagamento emitido pela associação — não substitui fatura nem tem validade fiscal.";

const METHOD_LABEL: Record<PaymentMethod, string> = {
  [PaymentMethod.CASH]: "Dinheiro",
  [PaymentMethod.MBWAY]: "MB WAY",
  [PaymentMethod.TRANSFER]: "Transferência",
  [PaymentMethod.CARD]: "Cartão",
  [PaymentMethod.OTHER]: "Outro",
};

export type PaymentReceiptClub = {
  name: string;
  address?: string | null;
  whatsapp?: string | null;
  instagram?: string | null;
  /** Optional club emblem bytes (PNG/JPEG). Missing logo must not fail generation. */
  logo?: Buffer | null;
};

export type PaymentReceiptLine = {
  description: string;
  period?: string | null;
  amountCents: number;
};

export type PaymentReceiptInput = {
  /** Stable id used for the deterministic COMP-YYYY-XXXXXX reference. */
  referenceSourceId: string;
  paidAt: Date | string;
  method: PaymentMethod;
  reference?: string | null;
  notes?: string | null;
  /** Amount recorded on this payment (or sum for a grouped receipt). */
  amountPaidCents: number;
  /** Full charge amount (or sum of charges). */
  chargeAmountCents: number;
  /** Remaining after this payment context. */
  remainingCents: number;
  athlete: {
    fullName: string;
    memberNumber?: string | null;
    email?: string | null;
  };
  lines: PaymentReceiptLine[];
  club: PaymentReceiptClub;
};

export type PaymentReceiptFile = {
  buffer: Buffer;
  reference: string;
  filename: string;
};

/** Deterministic internal reference: COMP-YYYY-XXXXXX from source id + year. */
export function buildReceiptReference(sourceId: string, paidAt: Date | string): string {
  const year = receiptYear(paidAt);
  const token = createHash("sha256")
    .update(`receipt:${sourceId}:${year}`)
    .digest("hex")
    .slice(0, 6)
    .toUpperCase();
  return `COMP-${year}-${token}`;
}

export function receiptYear(paidAt: Date | string): number {
  const d = typeof paidAt === "string" ? new Date(paidAt) : paidAt;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Lisbon",
    year: "numeric",
  }).formatToParts(d);
  return Number(parts.find((p) => p.type === "year")?.value ?? d.getUTCFullYear());
}

export function paymentMethodLabel(method: PaymentMethod): string {
  return METHOD_LABEL[method] ?? String(method);
}

export function chargeDescription(kind: ChargeKind, period: string, planName?: string | null): string {
  if (kind === ChargeKind.REGISTRATION || period === "INSCRICAO") {
    return "Taxa de inscrição";
  }
  if (kind === ChargeKind.MEMBERSHIP) {
    const label = periodLabelPt(period);
    return planName?.trim() ? `Quota — ${planName.trim()} (${label})` : `Quota — ${label}`;
  }
  const label = periodLabelPt(period);
  return `Mensalidade — ${label}`;
}

function euros(cents: number): string {
  return pt.formatCurrency(cents);
}

function datePt(input: Date | string): string {
  return pt.formatDate(input);
}

/** Build a single-page non-fiscal payment receipt PDF. */
export function buildPaymentReceiptPdf(input: PaymentReceiptInput): Promise<PaymentReceiptFile> {
  const reference = buildReceiptReference(input.referenceSourceId, input.paidAt);
  const filename = `comprovativo-${reference}.pdf`;

  return new Promise<PaymentReceiptFile>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 48,
      compress: false,
      info: {
        Title: "Comprovativo de pagamento",
        Author: input.club.name || getBrandConfig().clubName,
      },
    });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () =>
      resolve({ buffer: Buffer.concat(chunks), reference, filename }),
    );
    doc.on("error", reject);

    const left = doc.page.margins.left;
    const usable = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    let y = doc.page.margins.top;

    // Header: optional logo + club identity (same brand red as list exports)
    const drewLogo = tryDrawLogo(doc, input.club.logo, left, y, 64);
    const textLeft = drewLogo ? left + 76 : left;
    doc
      .font("Helvetica-Bold")
      .fontSize(14)
      .fillColor(PDF_BRAND.text)
      .text(toPdfText(input.club.name || getBrandConfig().clubName), textLeft, y, {
        width: usable - (textLeft - left),
      });
    doc.font("Helvetica").fontSize(9).fillColor(PDF_BRAND.muted);
    const contactLines = [
      input.club.address?.trim(),
      input.club.whatsapp?.trim() ? `WhatsApp: ${input.club.whatsapp.trim()}` : null,
      input.club.instagram?.trim() ? `Instagram: ${input.club.instagram.trim()}` : null,
    ].filter(Boolean) as string[];
    for (const line of contactLines) {
      doc.text(toPdfText(line), textLeft, doc.y, { width: usable - (textLeft - left) });
    }
    y = Math.max(doc.y, y + 72) + 16;

    doc
      .moveTo(left, y)
      .lineTo(left + usable, y)
      .lineWidth(1.5)
      .strokeColor(PDF_BRAND.accent)
      .stroke();
    y += 18;

    doc
      .font("Helvetica-Bold")
      .fontSize(18)
      .fillColor(PDF_BRAND.text)
      .text("COMPROVATIVO DE PAGAMENTO", left, y, { width: usable, align: "center" });
    y = doc.y + 6;
    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor(PDF_BRAND.muted)
      .text(toPdfText(`Referência interna: ${reference}`), left, y, {
        width: usable,
        align: "center",
      });
    y = doc.y + 18;

    const drawSection = (title: string, rows: Array<[string, string]>) => {
      doc
        .font("Helvetica-Bold")
        .fontSize(11)
        .fillColor(PDF_BRAND.accent)
        .text(toPdfText(title), left, y);
      y = doc.y + 6;
      for (const [label, value] of rows) {
        if (!value) continue;
        doc
          .font("Helvetica-Bold")
          .fontSize(9)
          .fillColor("#333333")
          .text(toPdfText(label), left, y, {
            width: 140,
            continued: false,
          });
        doc
          .font("Helvetica")
          .fontSize(9)
          .fillColor(PDF_BRAND.text)
          .text(toPdfText(value), left + 150, y, { width: usable - 150 });
        y = Math.max(doc.y, y + 14);
      }
      y += 10;
    };

    drawSection("Atleta", [
      ["Nome", input.athlete.fullName],
      ["N.º de sócio", input.athlete.memberNumber?.trim() || "-"],
      ["Email", input.athlete.email?.trim() || "-"],
    ]);

    const paymentRows: Array<[string, string]> = [
      ["Data do pagamento", datePt(input.paidAt)],
      ["Método", paymentMethodLabel(input.method)],
    ];
    if (input.reference?.trim()) paymentRows.push(["Referência", input.reference.trim()]);
    if (input.notes?.trim()) paymentRows.push(["Notas", input.notes.trim()]);
    paymentRows.push(["Valor pago", euros(input.amountPaidCents)]);
    paymentRows.push(["Valor da cobrança", euros(input.chargeAmountCents)]);
    const statusLabel =
      input.remainingCents > 0
        ? `Parcial (em falta: ${euros(input.remainingCents)})`
        : "Pago";
    paymentRows.push(["Estado", statusLabel]);
    drawSection("Pagamento", paymentRows);

    doc
      .font("Helvetica-Bold")
      .fontSize(11)
      .fillColor(PDF_BRAND.accent)
      .text("Descrição", left, y);
    y = doc.y + 6;
    for (const line of input.lines) {
      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor(PDF_BRAND.text)
        .text(toPdfText(line.description), left, y, { width: usable - 100 });
      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor(PDF_BRAND.text)
        .text(toPdfText(euros(line.amountCents)), left + usable - 90, y, {
          width: 90,
          align: "right",
        });
      y = Math.max(doc.y, y + 14);
    }

    y = Math.max(y + 24, doc.page.height - doc.page.margins.bottom - 56);
    doc
      .moveTo(left, y)
      .lineTo(left + usable, y)
      .lineWidth(0.6)
      .strokeColor(PDF_BRAND.rule)
      .stroke();
    y += 10;
    doc
      .font("Helvetica")
      .fontSize(8)
      .fillColor(PDF_BRAND.footer)
      .text(toPdfText(RECEIPT_DISCLAIMER), left, y, { width: usable, align: "center" });

    doc.end();
  });
}
