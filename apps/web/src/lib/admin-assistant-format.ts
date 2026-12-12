import { csvSafeCell } from "@vh/shared";
import { formatCurrency, formatDate, formatNumber } from "@/lib/format";
import type { AssistantTable } from "@/lib/assistant";

export type AssistantCellTone =
  | "neutral"
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "muted";

export type AssistantDisplayCell =
  | { kind: "text"; text: string }
  | { kind: "pill"; text: string; tone: AssistantCellTone }
  | { kind: "link"; text: string; href: string };

export type AssistantKpi = { label: string; value: string };

export type AssistantChartBar = { label: string; value: number; display: string };

export type AssistantChart = {
  title: string;
  bars: AssistantChartBar[];
  unit: "euro" | "count";
};

const MEMBER_ID_KEYS = ["_registo", "_memberId", "memberId", "Id", "id"] as const;

const STATUS_PILLS: Record<string, { text: string; tone: AssistantCellTone }> = {
  PAID: { text: "Pago", tone: "success" },
  PENDING: { text: "Pendente", tone: "warning" },
  OVERDUE: { text: "Em atraso", tone: "danger" },
  PARTIAL: { text: "Parcial", tone: "info" },
  CANCELLED: { text: "Anulado", tone: "muted" },
  CANCELED: { text: "Anulado", tone: "muted" },
  WAIVED: { text: "Isento", tone: "muted" },
  UNPAID: { text: "Em falta", tone: "danger" },
  NONE: { text: "Sem cobrança", tone: "muted" },
  ACTIVE: { text: "Ativo", tone: "success" },
  PAUSED: { text: "Em pausa", tone: "warning" },
  LEFT: { text: "Saiu", tone: "muted" },
  MONTHLY: { text: "Mensalidade", tone: "neutral" },
  REGISTRATION: { text: "Inscrição", tone: "neutral" },
  MEMBERSHIP: { text: "Quota", tone: "neutral" },
  TRAINING: { text: "Mensalidade", tone: "neutral" },
  NEW: { text: "Nova", tone: "info" },
  CONTACTED: { text: "Contactada", tone: "warning" },
  CONVERTED: { text: "Convertida", tone: "success" },
  ARCHIVED: { text: "Arquivada", tone: "muted" },
  ORIGINAL: { text: "Original", tone: "muted" },
  CUSTOMISED: { text: "Personalizado", tone: "info" },
  CUSTOMIZED: { text: "Personalizado", tone: "info" },
};

const EURO_COLUMN_RE = /(€|euro|valor|total|receita|pago|em falta|amount)/i;
const COUNT_COLUMN_RE = /(contagem|total|atletas|pagamentos|registos|quantidade)/i;
const DATE_COLUMN_RE = /(data|vencimento|criad|atualiz|edit)/i;
const NAME_COLUMN_RE = /^(nome|atleta|sócio|socio)$/i;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}(?:[T ].*)?$/;
const EURO_STRING_RE = /^-?\d{1,3}(?:[.\s]\d{3})*(?:,\d{1,2})?\s*€?$|^-?\d+(?:,\d{1,2})?\s*€?$/;

/** Map raw enum / status tokens to a pt-PT pill when recognized. */
export function assistantStatusPill(
  raw: string,
): { text: string; tone: AssistantCellTone } | null {
  const key = raw.trim().toUpperCase().replace(/\s+/g, "_");
  return STATUS_PILLS[key] ?? null;
}

export function memberIdFromRow(
  row: Record<string, string | number | boolean | null>,
): string | null {
  for (const key of MEMBER_ID_KEYS) {
    const value = row[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

export function athleteHrefFromRow(
  row: Record<string, string | number | boolean | null>,
): string | null {
  const id = memberIdFromRow(row);
  return id ? `/admin/atletas?registo=${encodeURIComponent(id)}` : null;
}

/** Visible columns only (hide internal id keys). */
export function visibleAssistantColumns(columns: string[]): string[] {
  return columns.filter((c) => !MEMBER_ID_KEYS.includes(c as (typeof MEMBER_ID_KEYS)[number]));
}

function parseEuroNumber(value: string | number): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const raw = String(value).trim().replace(/\s*€\s*$/, "").replace(/\s/g, "");
  if (!raw) return null;
  // "1.234,56" or "35,00" or "35"
  if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(raw) || /^\d+,\d{1,2}$/.test(raw) || /^\d+$/.test(raw)) {
    const normalized = raw.replace(/\./g, "").replace(",", ".");
    const n = Number(normalized);
    return Number.isFinite(n) ? n : null;
  }
  // Already decimal with dot
  if (/^\d+(\.\d+)?$/.test(raw)) {
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** Format a cell for display: pills, currency, dates, athlete links. */
export function formatAssistantCell(
  column: string,
  value: string | number | boolean | null | undefined,
  row: Record<string, string | number | boolean | null>,
): AssistantDisplayCell {
  if (value == null) return { kind: "text", text: "—" };
  if (typeof value === "boolean") {
    return {
      kind: "pill",
      text: value ? "Sim" : "Não",
      tone: value ? "success" : "muted",
    };
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    if (EURO_COLUMN_RE.test(column)) {
      return { kind: "text", text: formatEuroAmount(value) };
    }
    return { kind: "text", text: String(value) };
  }

  const text = String(value).trim();
  if (!text) return { kind: "text", text: "—" };

  const pill = assistantStatusPill(text);
  if (pill) return { kind: "pill", ...pill };

  if (EURO_COLUMN_RE.test(column)) {
    const euros = parseEuroNumber(text);
    if (euros != null) return { kind: "text", text: formatEuroAmount(euros) };
  } else if (EURO_STRING_RE.test(text) && /€/.test(text)) {
    const euros = parseEuroNumber(text);
    if (euros != null) return { kind: "text", text: formatEuroAmount(euros) };
  }

  if (DATE_COLUMN_RE.test(column) || ISO_DATE_RE.test(text)) {
    if (ISO_DATE_RE.test(text)) {
      return { kind: "text", text: formatDate(text.slice(0, 10)) };
    }
  }

  if (NAME_COLUMN_RE.test(column)) {
    const href = athleteHrefFromRow(row);
    if (href) return { kind: "link", text, href };
  }

  return { kind: "text", text };
}

export function formatEuroAmount(euros: number): string {
  return formatCurrency(Math.round(euros * 100));
}

export function localizeAssistantHeader(header: string): string {
  return header.replace(/\s*\(€\)\s*$/, "").trim() || header;
}

/** Plain string used in CSV / accessibility. */
export function assistantCellPlainText(cell: AssistantDisplayCell): string {
  return cell.text;
}

export function deriveAssistantKpis(table: AssistantTable): AssistantKpi[] {
  const columns = visibleAssistantColumns(table.columns);
  const rows = table.rows;
  const kpis: AssistantKpi[] = [
    {
      label: "Registos",
      value: String(rows.length),
    },
  ];

  for (const col of columns) {
    if (!EURO_COLUMN_RE.test(col)) continue;
    let sum = 0;
    let hit = 0;
    for (const row of rows) {
      const raw = row[col];
      if (raw == null || typeof raw === "boolean") continue;
      const n = parseEuroNumber(raw);
      if (n == null) continue;
      sum += n;
      hit += 1;
    }
    if (hit > 0) {
      kpis.push({ label: localizeAssistantHeader(col), value: formatEuroAmount(sum) });
    }
  }

  // Cap to a compact strip
  return kpis.slice(0, 4);
}

function isNumericBreakdownTable(table: AssistantTable): boolean {
  const columns = visibleAssistantColumns(table.columns);
  if (rowsTooMany(table.rows.length)) return false;
  const hasEuro = columns.some((c) => EURO_COLUMN_RE.test(c));
  const hasCount = columns.some((c) => COUNT_COLUMN_RE.test(c) && !EURO_COLUMN_RE.test(c));
  const hasLabel = columns.some(
    (c) =>
      /^(m[eé]trica|m[eê]s|grupo|modalidade|[aá]rea|canal|tipo|estado|nome)$/i.test(c) ||
      /modalidade|m[eê]s|grupo/i.test(c),
  );
  return hasLabel && (hasEuro || hasCount);
}

function rowsTooMany(n: number): boolean {
  return n < 1 || n > 12;
}

/** Build a compact bar chart when the table is a numeric breakdown (≤12 rows). */
export function deriveAssistantChart(table: AssistantTable): AssistantChart | null {
  if (!isNumericBreakdownTable(table)) return null;
  const columns = visibleAssistantColumns(table.columns);
  const labelCol =
    columns.find((c) =>
      /^(m[eé]trica|m[eê]s|grupo|modalidade|[aá]rea|canal|tipo|estado|nome)$/i.test(c),
    ) ?? columns[0];
  if (!labelCol) return null;

  const euroCol = columns.find((c) => EURO_COLUMN_RE.test(c));
  const countCol = columns.find((c) => COUNT_COLUMN_RE.test(c) && !EURO_COLUMN_RE.test(c));
  const valueCol = euroCol ?? countCol;
  if (!valueCol) return null;

  const unit: "euro" | "count" = euroCol ? "euro" : "count";
  const bars: AssistantChartBar[] = [];
  for (const row of table.rows) {
    const labelRaw = row[labelCol];
    const valueRaw = row[valueCol];
    if (labelRaw == null || typeof labelRaw === "boolean") continue;
    if (valueRaw == null || typeof valueRaw === "boolean") continue;
    const value = unit === "euro" ? parseEuroNumber(valueRaw) : Number(valueRaw);
    if (value == null || !Number.isFinite(value) || value < 0) continue;
    const label = String(labelRaw);
    bars.push({
      label: label.length > 18 ? `${label.slice(0, 16)}…` : label,
      value,
      display: unit === "euro" ? formatEuroAmount(value) : String(Math.round(value)),
    });
  }
  if (bars.length < 1) return null;
  return { title: table.title, bars, unit };
}

/**
 * Always-quoted, formula-injection-safe CSV cell (Excel / LibreOffice). Line breaks are
 * normalized to \n; the guard itself is the shared csvSafeCell, so leading whitespace
 * before = + - @ (" =cmd") is caught too.
 */
export function sanitizeCsvCell(value: string): string {
  return csvSafeCell(value.replace(/\r\n?/g, "\n"), { quoteAll: true });
}

/** UTF-8 CSV with BOM for Excel on Windows; localized headers/values. */
export function buildAssistantCsv(table: AssistantTable): string {
  const columns = visibleAssistantColumns(table.columns);
  const headers = columns.map((c) => sanitizeCsvCell(localizeAssistantHeader(c)));
  const lines = [headers.join(";")];
  for (const row of table.rows) {
    const cells = columns.map((col) => {
      const cell = formatAssistantCell(col, row[col], row);
      return sanitizeCsvCell(assistantCellPlainText(cell));
    });
    lines.push(cells.join(";"));
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function downloadAssistantCsv(table: AssistantTable, filename?: string): void {
  const csv = buildAssistantCsv(table);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const safe =
    (filename ?? table.title)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "assistente";
  a.href = url;
  a.download = `${safe}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

const FOLLOWUPS_BY_TOOL: Record<string, string[]> = {
  listAthletesByPaymentStatus: [
    "Quem tem mensalidades em atraso?",
    "Resumo de receitas dos últimos 3 meses",
    "Quantos atletas pagaram este mês?",
  ],
  getPaymentSummary: [
    "Quem tem mensalidades em atraso?",
    "Quantos atletas pagaram este mês?",
    "Resumo de receitas dos últimos 3 meses",
  ],
  listUnpaidMembers: [
    "Quantos atletas pagaram este mês?",
    "Últimas inscrições recebidas",
    "Resumo de receitas dos últimos 3 meses",
  ],
  listOverdueMembers: [
    "Quantos atletas pagaram este mês?",
    "Últimas inscrições recebidas",
    "Quem tem quotas de sócio em atraso?",
  ],
  getRevenueByMonth: [
    "Quantos atletas pagaram este mês?",
    "Quem tem mensalidades em atraso?",
    "Últimas inscrições recebidas",
  ],
  listRecentEnrollments: [
    "Quantos atletas pagaram este mês?",
    "Quem tem mensalidades em atraso?",
    "Quantos atletas há em cada modalidade?",
  ],
  getRegistrationSummary: [
    "Últimas inscrições recebidas",
    "Quantos atletas pagaram este mês?",
  ],
  listAthletesByRegistrationStatus: [
    "Últimas inscrições recebidas",
    "Quantos atletas pagaram este mês?",
  ],
  listModalitiesWithAthleteCounts: [
    "Quais são os horários de treino?",
    "Que eventos estão publicados?",
  ],
  getClubContentOverview: [
    "Quais as últimas notícias?",
    "Quais são os horários de treino?",
  ],
  listTrainingSchedule: [
    "Quantos atletas há em cada modalidade?",
    "Que eventos estão publicados?",
  ],
  getMemberStatus: [
    "Quem tem mensalidades em atraso?",
    "Quantos atletas pagaram este mês?",
  ],
};

const DEFAULT_FOLLOWUPS = [
  "Quantos atletas pagaram este mês?",
  "Quem tem mensalidades em atraso?",
  "Últimas inscrições recebidas",
];

/** 2–3 contextual follow-ups from tools / table titles (never repeats the last question). */
export function assistantFollowUps(input: {
  toolsUsed: string[];
  tables: AssistantTable[];
  lastQuestion?: string;
}): string[] {
  const pool: string[] = [];
  for (const tool of input.toolsUsed) {
    const list = FOLLOWUPS_BY_TOOL[tool];
    if (list) pool.push(...list);
  }
  const titleBlob = input.tables.map((t) => t.title.toLowerCase()).join(" ");
  if (/atraso/.test(titleBlob)) {
    pool.push("Quantos atletas pagaram este mês?", "Últimas inscrições recebidas");
  } else if (/pagamento|receita|pago/.test(titleBlob)) {
    pool.push("Quem tem mensalidades em atraso?", "Resumo de receitas dos últimos 3 meses");
  } else if (/inscri/.test(titleBlob)) {
    pool.push("Quantos atletas pagaram este mês?", "Quem tem mensalidades em atraso?");
  }
  if (!pool.length) pool.push(...DEFAULT_FOLLOWUPS);

  const last = input.lastQuestion?.trim().toLowerCase() ?? "";
  const unique: string[] = [];
  for (const q of pool) {
    if (q.trim().toLowerCase() === last) continue;
    if (unique.some((u) => u.toLowerCase() === q.toLowerCase())) continue;
    unique.push(q);
    if (unique.length >= 3) break;
  }
  return unique.slice(0, 3);
}

export const ASSISTANT_SESSION_KEY = "vh-admin-assistente-v2";

/**
 * Chart for tables from free questions (SQL): one text column for the labels and the first
 * numeric column for the bars, between 2 and 12 rows, no negative values.
 */
export function deriveSqlChart(table: AssistantTable): AssistantChart | null {
  if (!table.sql || table.rows.length < 2 || table.rows.length > 12) return null;
  const columns = table.columns;
  const isNumeric = (col: string) => table.rows.every((r) => typeof r[col] === "number" || r[col] == null)
    && table.rows.some((r) => typeof r[col] === "number");
  const labelCol = columns.find((c) => !isNumeric(c) && table.rows.every((r) => typeof r[c] !== "boolean"));
  const valueCol = columns.find((c) => c !== labelCol && isNumeric(c));
  if (!labelCol || !valueCol) return null;
  const unit: "euro" | "count" = /euros?/i.test(valueCol) ? "euro" : "count";
  const bars: AssistantChartBar[] = [];
  for (const row of table.rows) {
    const value = row[valueCol];
    if (typeof value !== "number" || value < 0) continue;
    const label = row[labelCol] == null ? "—" : String(row[labelCol]);
    bars.push({
      label: label.length > 18 ? `${label.slice(0, 16)}…` : label,
      value,
      display: unit === "euro" ? formatEuroAmount(value) : formatNumber(value, { maximumFractionDigits: 2 }),
    });
  }
  if (bars.length < 2) return null;
  return { title: table.title, bars, unit };
}
