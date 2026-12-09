import PDFDocument from "pdfkit";
import { getFormat, plural } from "@vh/shared";
import { buildCsv, formatEurosCsv } from "../billing/billing.utils";
import { PERIOD_PAYMENT_LABEL, type PeriodPaymentStatus } from "./period-payment";

/** CSV/PDF exports stay Portuguese regardless of the public site language. */
const pt = getFormat("pt");

/** One exported athlete/member. Citizen-card numbers are never a field here. */
export type MemberExportRow = {
  memberNumber: string | null;
  fullName: string;
  modalities: string;
  plan: string;
  period: string;
  paymentStatus: PeriodPaymentStatus;
  amountCents: number;
  paidAt: string | null;
};

const COLUMNS = [
  "N.º Sócio",
  "Nome",
  "Modalidades",
  "Plano",
  "Período",
  "Estado Pagamento",
  "Valor (€)",
  "Data Pagamento",
] as const;

function formatDatePt(iso: string | null): string {
  if (!iso) return "";
  return pt.formatDate(iso);
}

export function buildMembersCsv(rows: MemberExportRow[]): string {
  return buildCsv(
    [...COLUMNS],
    rows.map((r) => [
      r.memberNumber ?? "",
      r.fullName,
      r.modalities,
      r.plan,
      r.period,
      PERIOD_PAYMENT_LABEL[r.paymentStatus],
      formatEurosCsv(r.amountCents),
      formatDatePt(r.paidAt),
    ]),
  );
}

export function renderMembersPdf(
  rows: MemberExportRow[],
  meta: { title: string; subtitle?: string; generatedAt?: Date },
): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 36, layout: "landscape" });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const columns: Array<{ label: string; width: number; get: (r: MemberExportRow) => string }> = [
      { label: "N.º Sócio", width: 70, get: (r) => r.memberNumber || "—" },
      { label: "Nome", width: 150, get: (r) => r.fullName || "—" },
      { label: "Modalidades", width: 140, get: (r) => r.modalities || "—" },
      { label: "Plano", width: 120, get: (r) => r.plan || "—" },
      { label: "Período", width: 60, get: (r) => r.period },
      { label: "Estado", width: 80, get: (r) => PERIOD_PAYMENT_LABEL[r.paymentStatus] },
      { label: "Valor", width: 60, get: (r) => `${formatEurosCsv(r.amountCents)} €` },
      { label: "Pago em", width: 70, get: (r) => formatDatePt(r.paidAt) || "—" },
    ];

    doc.fontSize(16).text(meta.title);
    if (meta.subtitle) doc.fontSize(10).fillColor("#555555").text(meta.subtitle);
    doc
      .fontSize(9)
      .fillColor("#555555")
      .text(`Gerado em ${(meta.generatedAt ?? new Date()).toISOString().slice(0, 10)}`);
    doc.moveDown();

    const drawHeader = () => {
      let x = doc.page.margins.left;
      const y = doc.y;
      doc.fontSize(9).fillColor("#000000");
      for (const col of columns) {
        doc.text(col.label, x, y, { width: col.width - 4, lineBreak: false });
        x += col.width;
      }
      doc.y = y + 14;
      doc
        .moveTo(doc.page.margins.left, doc.y)
        .lineTo(doc.page.width - doc.page.margins.right, doc.y)
        .stroke("#999999");
      doc.y += 4;
    };

    drawHeader();
    const bottom = doc.page.height - doc.page.margins.bottom - 20;
    for (const row of rows) {
      if (doc.y > bottom) {
        doc.addPage();
        drawHeader();
      }
      let x = doc.page.margins.left;
      const y = doc.y;
      doc.fontSize(8).fillColor("#000000");
      for (const col of columns) {
        doc.text(col.get(row), x, y, { width: col.width - 4, height: 11, ellipsis: true });
        x += col.width;
      }
      doc.y = y + 13;
    }

    const total = rows.reduce((sum, r) => sum + r.amountCents, 0);
    doc.moveDown();
    doc
      .fontSize(10)
      .fillColor("#000000")
      .text(
        `${plural(rows.length, "registo", "registos")} · Total do período: ${formatEurosCsv(total)} €`,
        doc.page.margins.left,
      );
    doc.end();
  });
}
