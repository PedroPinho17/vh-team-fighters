import PDFDocument from "pdfkit";
import { getFormat, plural } from "@vh/shared";
import { ChargeKind, ChargeStatus } from "@vh/database";
import { buildCsv, formatEurosCsv } from "../billing/billing.utils";

/** CSV/PDF exports stay Portuguese regardless of the public site language. */
const pt = getFormat("pt");

/** Flattened charge row used for list responses and exports. */
export type ChargeRow = {
  id: string;
  memberId: string;
  planId: string | null;
  kind: ChargeKind;
  period: string;
  suggestedAmountCents: number;
  amountCents: number;
  amountOverridden: boolean;
  overrideReason: string | null;
  dueDate: string;
  status: ChargeStatus;
  waivedReason: string | null;
  paidCents: number;
  remainingCents: number;
  isOverdue: boolean;
  /** True when any active modality price group needs coach confirmation. */
  amountPendingConfirmation: boolean;
  member: {
    id: string;
    fullName: string;
    email: string | null;
    phone: string | null;
    memberNumber: string | null;
    photoKey: string | null;
    /** Active modality names (athletes), in the site order. */
    modalities: string[];
    /** Own or guardian email / valid phone, as «Enviar notificação» resolves them. */
    hasEmail: boolean;
    hasPhone: boolean;
  } | null;
  plan: { id: string; name: string; kind: string } | null;
  whatsappUrl: string | null;
  /** Last «Enviar notificação» that reached this athlete (any channel), ISO; null if none. */
  lastNotifiedAt: string | null;
};

const STATUS_LABEL: Record<ChargeStatus, string> = {
  [ChargeStatus.PENDING]: "Pendente",
  [ChargeStatus.PARTIAL]: "Parcial",
  [ChargeStatus.PAID]: "Pago",
  [ChargeStatus.WAIVED]: "Dispensado",
};

const KIND_LABEL: Record<ChargeKind, string> = {
  [ChargeKind.REGISTRATION]: "Inscrição",
  [ChargeKind.MONTHLY]: "Mensalidade",
  [ChargeKind.MEMBERSHIP]: "Quota de sócio",
};

function formatDatePt(iso: string): string {
  return pt.formatDate(iso);
}

/** Athlete's active modalities («Boxe, Kickboxing»); `empty` when there are none. */
export function modalitiesLabel(row: Pick<ChargeRow, "member">, empty: string): string {
  const names = row.member?.modalities ?? [];
  return names.length ? names.join(", ") : empty;
}

export function buildChargesCsv(rows: ChargeRow[]): string {
  return buildCsv(
    [
      "Nome",
      "Nº sócio",
      "Email",
      "Telefone",
      "Tipo",
      "Modalidades",
      "Período",
      "Vencimento",
      "Valor (EUR)",
      "Pago (EUR)",
      "Em dívida (EUR)",
      "Estado",
      "Em atraso",
    ],
    rows.map((r) => [
      r.member?.fullName ?? "",
      r.member?.memberNumber ?? "",
      r.member?.email ?? "",
      r.member?.phone ?? "",
      KIND_LABEL[r.kind],
      modalitiesLabel(r, ""),
      r.period,
      r.dueDate,
      formatEurosCsv(r.amountCents),
      formatEurosCsv(r.paidCents),
      formatEurosCsv(r.remainingCents),
      STATUS_LABEL[r.status],
      r.isOverdue ? "Sim" : "Não",
    ]),
  );
}

export function renderChargesPdf(
  rows: ChargeRow[],
  meta: { title: string; subtitle?: string; generatedAt?: Date },
): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 36, layout: "landscape" });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const columns = [
      { label: "Nome", width: 170, get: (r: ChargeRow) => r.member?.fullName ?? "-" },
      { label: "Modalidades", width: 120, get: (r: ChargeRow) => modalitiesLabel(r, "-") },
      { label: "Período", width: 60, get: (r: ChargeRow) => r.period },
      { label: "Vencimento", width: 70, get: (r: ChargeRow) => formatDatePt(r.dueDate) },
      { label: "Valor", width: 60, get: (r: ChargeRow) => `${formatEurosCsv(r.amountCents)} €` },
      { label: "Pago", width: 60, get: (r: ChargeRow) => `${formatEurosCsv(r.paidCents)} €` },
      {
        label: "Em dívida",
        width: 65,
        get: (r: ChargeRow) => `${formatEurosCsv(r.remainingCents)} €`,
      },
      {
        label: "Estado",
        width: 70,
        get: (r: ChargeRow) => STATUS_LABEL[r.status] + (r.isOverdue ? " (atraso)" : ""),
      },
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

    const totalDue = rows.reduce((sum, r) => sum + r.remainingCents, 0);
    doc.moveDown();
    doc
      .fontSize(10)
      .fillColor("#000000")
      .text(`${plural(rows.length, "cobrança", "cobranças")} · Total em dívida: ${formatEurosCsv(totalDue)} €`, doc.page.margins.left);
    doc.end();
  });
}

/** Column of `renderTablePdf`: header, width in points and the cell text of a row. */
export type PdfTableColumn<T> = {
  label: string;
  width: number;
  align?: "left" | "right";
  get: (row: T) => string;
};

/**
 * Plain table report with the same PDF library as the charges export: title, subtitle
 * lines, a repeated header row, light zebra rows, a totals line and «Página i de n» on every
 * page. Black on white with grey rules, so it prints well in black and white.
 */
export function renderTablePdf<T>(
  rows: T[],
  meta: {
    title: string;
    lines?: string[];
    columns: Array<PdfTableColumn<T>>;
    totals?: string;
    layout?: "portrait" | "landscape";
    emptyText?: string;
  },
): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 40,
      layout: meta.layout ?? "portrait",
      bufferPages: true,
      info: { Title: meta.title },
    });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const left = doc.page.margins.left;
    const right = doc.page.width - doc.page.margins.right;
    doc.font("Helvetica-Bold").fontSize(16).fillColor("#000000").text(meta.title, left);
    doc.font("Helvetica").fontSize(9).fillColor("#333333");
    for (const line of meta.lines ?? []) doc.text(line, left);
    doc.moveDown(0.8);

    const drawHeader = () => {
      let x = left;
      const y = doc.y;
      doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#000000");
      for (const col of meta.columns) {
        doc.text(col.label, x + 2, y, { width: col.width - 4, lineBreak: false, align: col.align ?? "left" });
        x += col.width;
      }
      doc.y = y + 13;
      doc.moveTo(left, doc.y).lineTo(right, doc.y).lineWidth(0.8).stroke("#000000");
      doc.y += 3;
    };

    drawHeader();
    const rowHeight = 14;
    // Room for the footer (page number) at the bottom of every page.
    const bottom = doc.page.height - doc.page.margins.bottom - 24;
    rows.forEach((row, index) => {
      if (doc.y + rowHeight > bottom) {
        doc.addPage();
        drawHeader();
      }
      const y = doc.y;
      if (index % 2 === 1) {
        doc.rect(left, y - 2, right - left, rowHeight).fill("#eeeeee");
      }
      let x = left;
      doc.font("Helvetica").fontSize(8).fillColor("#000000");
      for (const col of meta.columns) {
        doc.text(col.get(row), x + 2, y + 1, {
          width: col.width - 4,
          height: rowHeight - 3,
          ellipsis: true,
          lineBreak: false,
          align: col.align ?? "left",
        });
        x += col.width;
      }
      doc.y = y + rowHeight;
    });
    if (!rows.length) {
      doc.font("Helvetica").fontSize(9).fillColor("#333333").text(meta.emptyText ?? "Sem registos.", left);
    }

    doc.moveTo(left, doc.y + 2).lineTo(right, doc.y + 2).lineWidth(0.8).stroke("#000000");
    doc.y += 8;
    if (meta.totals) {
      if (doc.y + 14 > bottom) doc.addPage();
      doc.font("Helvetica-Bold").fontSize(9.5).fillColor("#000000").text(meta.totals, left);
    }

    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i += 1) {
      doc.switchToPage(i);
      // Writing inside the bottom margin must not open a new page.
      const margin = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      const footerY = doc.page.height - margin + 12;
      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#333333")
        .text(`Página ${i - range.start + 1} de ${range.count}`, left, footerY, {
          width: right - left,
          align: "right",
          lineBreak: false,
        });
      doc.page.margins.bottom = margin;
    }
    doc.end();
  });
}
