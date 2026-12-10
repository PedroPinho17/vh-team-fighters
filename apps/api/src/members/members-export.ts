import { getFormat, plural } from "@vh/shared";
import { buildCsv, formatEurosCsv } from "../billing/billing.utils";
import {
  joinPdfParts,
  renderBrandedTablePdf,
  type PdfClubBrand,
  type PdfTableColumn,
} from "../pdf";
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
  meta: {
    title: string;
    subtitle?: string;
    generatedAt?: Date;
    brand?: PdfClubBrand | null;
  },
): Promise<Buffer> {
  const total = rows.reduce((sum, r) => sum + r.amountCents, 0);
  const columns: Array<PdfTableColumn<MemberExportRow>> = [
    { label: "N.º Sócio", width: 70, get: (r) => r.memberNumber || "-" },
    { label: "Nome", width: 150, get: (r) => r.fullName || "-" },
    { label: "Modalidades", width: 140, get: (r) => r.modalities || "-" },
    { label: "Plano", width: 120, get: (r) => r.plan || "-" },
    { label: "Período", width: 60, get: (r) => r.period },
    { label: "Estado", width: 80, get: (r) => PERIOD_PAYMENT_LABEL[r.paymentStatus] },
    {
      label: "Valor",
      width: 60,
      align: "right",
      get: (r) => `${formatEurosCsv(r.amountCents)} €`,
    },
    { label: "Pago em", width: 70, get: (r) => formatDatePt(r.paidAt) || "-" },
  ];

  return renderBrandedTablePdf(rows, {
    title: meta.title,
    filters: meta.subtitle,
    generatedAt: meta.generatedAt,
    brand: meta.brand,
    layout: "landscape",
    emptyText: "Nenhum registo corresponde aos filtros.",
    columns,
    summary: joinPdfParts([
      plural(rows.length, "registo", "registos"),
      `Total do período: ${formatEurosCsv(total)} €`,
    ]),
  });
}
