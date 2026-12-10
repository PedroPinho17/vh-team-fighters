import { getFormat, plural } from "@vh/shared";
import { ChargeKind, ChargeStatus } from "@vh/database";
import { buildCsv, formatEurosCsv } from "../billing/billing.utils";
import {
  joinPdfParts,
  renderBrandedTablePdf,
  type PdfClubBrand,
  type PdfTableColumn,
} from "../pdf";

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

export type { PdfTableColumn };

/** @deprecated Prefer `renderBrandedTablePdf` from `../pdf`. */
export { renderBrandedTablePdf as renderTablePdf } from "../pdf";

export function renderChargesPdf(
  rows: ChargeRow[],
  meta: {
    title: string;
    subtitle?: string;
    generatedAt?: Date;
    brand?: PdfClubBrand | null;
  },
): Promise<Buffer> {
  const totalDue = rows.reduce((sum, r) => sum + r.remainingCents, 0);
  const totalPaid = rows.reduce((sum, r) => sum + r.paidCents, 0);
  const overdue = rows.filter((r) => r.isOverdue).length;
  const columns: Array<PdfTableColumn<ChargeRow>> = [
    { label: "Nome", width: 170, get: (r) => r.member?.fullName ?? "-" },
    { label: "Modalidades", width: 120, get: (r) => modalitiesLabel(r, "-") },
    { label: "Período", width: 60, get: (r) => r.period },
    { label: "Vencimento", width: 70, get: (r) => formatDatePt(r.dueDate) },
    {
      label: "Valor",
      width: 60,
      align: "right",
      get: (r) => `${formatEurosCsv(r.amountCents)} €`,
    },
    {
      label: "Pago",
      width: 60,
      align: "right",
      get: (r) => `${formatEurosCsv(r.paidCents)} €`,
    },
    {
      label: "Em dívida",
      width: 65,
      align: "right",
      get: (r) => `${formatEurosCsv(r.remainingCents)} €`,
    },
    {
      label: "Estado",
      width: 70,
      get: (r) => STATUS_LABEL[r.status] + (r.isOverdue ? " (atraso)" : ""),
    },
  ];

  return renderBrandedTablePdf(rows, {
    title: meta.title,
    filters: meta.subtitle,
    generatedAt: meta.generatedAt,
    brand: meta.brand,
    layout: "landscape",
    emptyText: "Nenhuma cobrança corresponde aos filtros.",
    columns,
    summary: joinPdfParts([
      plural(rows.length, "cobrança", "cobranças"),
      `Pago: ${formatEurosCsv(totalPaid)} €`,
      `Em dívida: ${formatEurosCsv(totalDue)} €`,
      overdue > 0 ? `Em atraso: ${overdue}` : null,
    ]),
  });
}
