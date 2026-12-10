import { apiErrorMessage } from "@vh/shared";
import { adminFetch, ApiError } from "@/lib/admin-api";
import { getApiBase } from "@/lib/api";
import type { MemberStatus } from "@/lib/billing";
import { MEMBER_STATUS_LABEL } from "@/lib/billing";

export const IMPORT_MAX_BYTES = 2 * 1024 * 1024;
export const IMPORT_TEMPLATE_FALLBACK_FILENAME = "modelo-atletas-vh.xlsx";

export type ImportRegistrationMode = "CHARGE" | "LEGACY" | "EXEMPT";

export const CANONICAL_IMPORT_FIELDS = [
  "fullName",
  "email",
  "phone",
  "nif",
  "birthDate",
  "joinedAt",
  "modalities",
  "status",
  "monthlyFeeEur",
  "registrationMode",
  "exemptReason",
  "isMember",
  "memberNumber",
  "membershipPlan",
  "guardianName",
  "guardianPhone",
  "guardianEmail",
  "address",
  "notes",
] as const;

export type CanonicalImportField = (typeof CANONICAL_IMPORT_FIELDS)[number];

export const IMPORT_FIELD_LABELS_PT: Record<CanonicalImportField, string> = {
  fullName: "Nome completo",
  email: "Email",
  phone: "Telefone",
  nif: "NIF",
  birthDate: "Data de nascimento",
  joinedAt: "Data de entrada",
  modalities: "Modalidades",
  status: "Estado",
  monthlyFeeEur: "Mensalidade (€)",
  registrationMode: "Taxa de inscrição",
  exemptReason: "Motivo da isenção",
  isMember: "Sócio",
  memberNumber: "N.º Sócio",
  membershipPlan: "Plano de quota",
  guardianName: "Encarregado nome",
  guardianPhone: "Encarregado telefone",
  guardianEmail: "Encarregado email",
  address: "Morada",
  notes: "Notas",
};

export type ImportBatchOptions = {
  mapping?: Partial<Record<CanonicalImportField, string | null>>;
  defaultRegistrationMode?: ImportRegistrationMode;
  defaultExemptReason?: string;
  defaultModalityIds?: string[];
  defaultStatus?: MemberStatus;
  duplicatePolicy?: "skip" | "create";
};

export type ImportPreviewRow = {
  rowNumber: number;
  status: "ready" | "duplicate" | "error";
  parsed: {
    fullName: string;
    email?: string;
    phone?: string;
    nif?: string;
    birthDate?: string;
    joinedAt?: string;
    modalityNames: string[];
    memberStatus: MemberStatus;
    monthlyFeeCents?: number;
    registrationMode: ImportRegistrationMode;
    isMember: boolean;
    memberNumber?: string;
  };
  errors: string[];
  duplicateReasons: string[];
};

export type ImportPreviewResult = {
  fileName: string;
  totalRows: number;
  headers: string[];
  suggestedMapping: Record<string, string | null>;
  appliedMapping: Record<string, string | null>;
  counts: { ready: number; duplicate: number; error: number };
  rows: ImportPreviewRow[];
};

export type ImportCommitRowResult = {
  rowNumber: number;
  fullName: string;
  status: "imported" | "skipped" | "error";
  memberId?: string;
  reason?: string;
};

export type ImportCommitResult = {
  totalRows: number;
  importedCount: number;
  skippedDuplicates: number;
  errorCount: number;
  results: ImportCommitRowResult[];
};

/** Short labels for spreadsheet values and the preview table. */
export const IMPORT_REGISTRATION_MODE_LABEL: Record<ImportRegistrationMode, string> = {
  LEGACY: "Anterior à app",
  CHARGE: "Cobrar taxa de inscrição",
  EXEMPT: "Isenta",
};

export const IMPORT_PREVIEW_STATUS_LABEL: Record<ImportPreviewRow["status"], string> = {
  ready: "Pronto",
  duplicate: "Duplicado",
  error: "Com erro",
};

export const IMPORT_COMMIT_STATUS_LABEL: Record<ImportCommitRowResult["status"], string> = {
  imported: "Importado",
  skipped: "Ignorado",
  error: "Erro",
};

export { MEMBER_STATUS_LABEL as IMPORT_MEMBER_STATUS_LABEL };

const CSV_FORMULA_PREFIX = /^[\s\u00a0]*[=+\-@\t\r]/;

/** Neutralize spreadsheet formula injection in CSV cells (same rules as the API export). */
export function csvSafeCell(value: string | number | null | undefined): string {
  const raw = value == null ? "" : String(value);
  const formula = CSV_FORMULA_PREFIX.test(raw);
  const needsQuote = /[;"\n\r]/.test(raw) || formula;
  let cell = raw;
  if (formula) cell = `'${cell}`;
  if (needsQuote || cell.includes('"')) {
    return `"${cell.replace(/"/g, '""')}"`;
  }
  return cell;
}

export function buildImportReportCsv(rows: ImportCommitRowResult[]): string {
  const headers = ["Linha", "Nome", "Estado", "Motivo"];
  const data = rows
    .filter((r) => r.status === "skipped" || r.status === "error")
    .map((r) => [
      r.rowNumber,
      r.fullName,
      IMPORT_COMMIT_STATUS_LABEL[r.status],
      r.reason ?? "",
    ]);
  const lines = [
    headers.map(csvSafeCell).join(";"),
    ...data.map((row) => row.map(csvSafeCell).join(";")),
  ];
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function importableAthleteCount(
  counts: ImportPreviewResult["counts"],
  duplicatePolicy: "skip" | "create",
): number {
  return duplicatePolicy === "create" ? counts.ready + counts.duplicate : counts.ready;
}

function importFormBody(file: File, options: ImportBatchOptions): FormData {
  const body = new FormData();
  body.append("file", file);
  body.append("options", JSON.stringify(options));
  return body;
}

/** Download the Excel template for bulk athlete import. */
export async function downloadAthletesImportTemplate(): Promise<{ filename: string }> {
  const res = await fetch(`${getApiBase()}/api/admin/members/import/template`, {
    credentials: "include",
  });
  if (!res.ok) {
    throw new ApiError(res.status, apiErrorMessage(res.status, await res.text().catch(() => "")));
  }
  const blob = await res.blob();
  const disposition = res.headers.get("Content-Disposition") ?? "";
  const match = /filename="([^"]+)"/i.exec(disposition);
  const filename = match?.[1] ?? IMPORT_TEMPLATE_FALLBACK_FILENAME;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
  return { filename };
}

export async function previewAthletesImport(
  file: File,
  options: ImportBatchOptions = {},
): Promise<ImportPreviewResult> {
  return adminFetch<ImportPreviewResult>("/api/admin/members/import/preview", {
    method: "POST",
    body: importFormBody(file, options),
  });
}

export async function commitAthletesImport(
  file: File,
  options: ImportBatchOptions,
): Promise<ImportCommitResult> {
  return adminFetch<ImportCommitResult>("/api/admin/members/import/commit", {
    method: "POST",
    body: importFormBody(file, options),
  });
}

export function defaultRegistrationModeLabel(mode: ImportRegistrationMode): string {
  return IMPORT_REGISTRATION_MODE_LABEL[mode];
}