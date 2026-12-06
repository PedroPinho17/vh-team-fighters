import PDFDocument from "pdfkit";
import { ChargeKind, ChargeStatus } from "@vh/database";
import { buildCsv, formatEurosCsv } from "../billing/billing.utils";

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
  } | null;
  plan: { id: string; name: string; kind: string } | null;
  whatsappUrl: string | null;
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
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

export function buildChargesCsv(rows: ChargeRow[]): string {
  return buildCsv(
    [
      "Nome",
      "Nº sócio",
      "Email",
      "Telefone",
      "Tipo",
      "Plano",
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
      r.plan?.name ?? "",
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
      { label: "Plano", width: 120, get: (r: ChargeRow) => r.plan?.name ?? "-" },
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
      .text(`${rows.length} cobrança(s) · Total em dívida: ${formatEurosCsv(totalDue)} €`, doc.page.margins.left);
    doc.end();
  });
}
