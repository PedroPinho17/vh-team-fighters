import ExcelJS from "exceljs";
import { MemberStatus } from "@vh/database";
import {
  INVALID_NIF_MESSAGE,
  INVALID_PHONE_MESSAGE,
  MAX_CHARGE_AMOUNT_CENTS,
  isValidPhone,
  isValidPtNif,
  normalizePhone,
  normalizePtNif,
} from "@vh/shared";
import {
  CANONICAL_IMPORT_FIELDS,
  HEADER_ALIASES,
  IMPORT_EMPTY_FILE,
  IMPORT_INVALID_FORMAT,
  IMPORT_MAX_BYTES,
  IMPORT_MAX_ROWS,
  IMPORT_TOO_MANY_ROWS,
  IMPORT_FILE_TOO_LARGE,
  type CanonicalImportField,
} from "./members-import.constants";
import type { RegistrationMode } from "./members.dto";

export type ParsedTable = {
  headers: string[];
  /** Raw cell strings keyed by original header; rowNumber is 1-based Excel/CSV line (header = 1). */
  rows: Array<{ rowNumber: number; cells: Record<string, string> }>;
};

export type ImportLookup = {
  modalities: Array<{ id: string; name: string; slug: string }>;
  membershipPlans: Array<{ id: string; name: string }>;
  membershipEnabled: boolean;
  paymentsEnabled: boolean;
};

export type MappedRowValues = Partial<Record<CanonicalImportField, string>>;

export type ParsedAthleteRow = {
  rowNumber: number;
  fullName: string;
  email?: string;
  phone?: string;
  nif?: string;
  birthDate?: string;
  joinedAt?: string;
  modalityIds: string[];
  modalityNames: string[];
  memberStatus: MemberStatus;
  monthlyFeeCents?: number;
  registrationMode: RegistrationMode;
  exemptReason?: string;
  isMember: boolean;
  memberNumber?: string;
  membershipPlanId?: string;
  guardianName?: string;
  guardianPhone?: string;
  guardianEmail?: string;
  address?: string;
  notes?: string;
  errors: string[];
};

const XLSX_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

export function stripDiacritics(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "");
}

export function normalizeHeader(value: string): string {
  return stripDiacritics(value)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/**
 * Normalize cell values for import mapping. Leading `+`/`-` are kept (phone
 * numbers like `+351…`). Formula neutralization belongs on CSV export only.
 */
export function sanitizeCellText(raw: unknown): string {
  if (raw == null) return "";
  if (raw instanceof Date) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, "0");
    const d = String(raw.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return String(raw);
  }
  return String(raw).trim();
}

/** Strip Excel colour/condition brackets and quoted literals before date-token tests. */
export function looksLikeExcelDateNumFmt(numFmt: string): boolean {
  const cleaned = numFmt
    .replace(/\[[^\]]*\]/g, "")
    .replace(/"[^"]*"/g, "")
    .replace(/'[^']*'/g, "");
  return /[dmy]/i.test(cleaned);
}

export function suggestMapping(headers: string[]): Record<CanonicalImportField, string | null> {
  const mapping = Object.fromEntries(
    CANONICAL_IMPORT_FIELDS.map((field) => [field, null]),
  ) as Record<CanonicalImportField, string | null>;
  const used = new Set<string>();
  for (const header of headers) {
    const alias = HEADER_ALIASES[normalizeHeader(header)];
    if (!alias || mapping[alias] || used.has(header)) continue;
    mapping[alias] = header;
    used.add(header);
  }
  return mapping;
}

export function applyMapping(
  cells: Record<string, string>,
  mapping: Record<string, string | null | undefined>,
): MappedRowValues {
  const out: MappedRowValues = {};
  for (const field of CANONICAL_IMPORT_FIELDS) {
    const header = mapping[field];
    if (!header) continue;
    const value = cells[header];
    if (value != null && value !== "") out[field] = value;
  }
  return out;
}

export function assertImportFileBuffer(buffer: Buffer, fileName: string): "xlsx" | "csv" {
  if (buffer.byteLength > IMPORT_MAX_BYTES) {
    throw Object.assign(new Error(IMPORT_FILE_TOO_LARGE), { status: 400 });
  }
  if (buffer.byteLength >= 4 && buffer.subarray(0, 4).equals(XLSX_MAGIC)) {
    return "xlsx";
  }
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".xlsx")) {
    throw Object.assign(new Error(IMPORT_INVALID_FORMAT), { status: 400 });
  }
  // CSV: must be valid UTF-8 text (BOM-tolerant).
  try {
    const sample = buffer.subarray(0, Math.min(buffer.byteLength, 8192));
    const decoded = new TextDecoder("utf-8", { fatal: true }).decode(sample);
    if (decoded.includes("\u0000")) {
      throw new Error("null");
    }
  } catch {
    throw Object.assign(new Error(IMPORT_INVALID_FORMAT), { status: 400 });
  }
  if (!lower.endsWith(".csv") && !looksLikeCsv(buffer)) {
    throw Object.assign(new Error(IMPORT_INVALID_FORMAT), { status: 400 });
  }
  return "csv";
}

function looksLikeCsv(buffer: Buffer): boolean {
  const text = buffer.toString("utf8").replace(/^\uFEFF/, "").slice(0, 2000);
  return text.includes(";") || text.includes(",") || text.includes("\n");
}

export async function parseImportBuffer(
  buffer: Buffer,
  fileName: string,
): Promise<ParsedTable> {
  const kind = assertImportFileBuffer(buffer, fileName);
  const table = kind === "xlsx" ? await parseXlsx(buffer) : parseCsv(buffer);
  if (table.rows.length === 0) {
    throw Object.assign(new Error(IMPORT_EMPTY_FILE), { status: 400 });
  }
  if (table.rows.length > IMPORT_MAX_ROWS) {
    throw Object.assign(new Error(IMPORT_TOO_MANY_ROWS), { status: 400 });
  }
  return table;
}

async function parseXlsx(buffer: Buffer): Promise<ParsedTable> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  const sheet =
    workbook.getWorksheet("Atletas") ??
    workbook.worksheets.find((ws) => ws.rowCount > 0) ??
    workbook.worksheets[0];
  if (!sheet) {
    throw Object.assign(new Error(IMPORT_EMPTY_FILE), { status: 400 });
  }

  const headerRow = sheet.getRow(1);
  const headers: string[] = [];
  headerRow.eachCell({ includeEmpty: false }, (cell, col) => {
    headers[col - 1] = sanitizeCellText(cellText(cell));
  });
  const cleanHeaders = headers.map((h) => h.trim()).filter(Boolean);
  if (!cleanHeaders.length) {
    throw Object.assign(new Error(IMPORT_EMPTY_FILE), { status: 400 });
  }

  const rows: ParsedTable["rows"] = [];
  try {
    sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber === 1) return;
      const cells: Record<string, string> = {};
      let any = false;
      cleanHeaders.forEach((header, index) => {
        const cell = row.getCell(index + 1);
        const value = sanitizeCellText(cellText(cell));
        cells[header] = value;
        if (value) any = true;
      });
      if (any) {
        rows.push({ rowNumber, cells });
        // Stop early: 501 non-empty data rows already exceeds the 500-athlete limit.
        if (rows.length > IMPORT_MAX_ROWS) {
          throw Object.assign(new Error(IMPORT_TOO_MANY_ROWS), { status: 400 });
        }
      }
    });
  } catch (error) {
    if (error instanceof Error && error.message === IMPORT_TOO_MANY_ROWS) throw error;
    throw error;
  }
  return { headers: cleanHeaders, rows };
}

function cellText(cell: ExcelJS.Cell): unknown {
  if (cell.value == null) return "";
  if (cell.type === ExcelJS.ValueType.Date || cell.value instanceof Date) {
    return cell.value instanceof Date ? cell.value : cell.value;
  }
  if (typeof cell.value === "object" && "text" in cell.value && typeof cell.value.text === "string") {
    return cell.value.text;
  }
  if (typeof cell.value === "object" && "result" in cell.value) {
    return (cell.value as { result?: unknown }).result ?? "";
  }
  // Excel serial date stored as number with a real date numFmt (not currency like 0.00;[Red]-0.00)
  if (
    typeof cell.value === "number" &&
    cell.numFmt &&
    looksLikeExcelDateNumFmt(String(cell.numFmt))
  ) {
    return excelSerialToDate(cell.value);
  }
  return cell.value;
}

/** Excel serial date (days since 1899-12-30) → JS Date (UTC noon). */
export function excelSerialToDate(serial: number): Date {
  const utc = Date.UTC(1899, 11, 30) + Math.round(serial * 86400000);
  return new Date(utc);
}

export function parseCsv(buffer: Buffer): ParsedTable {
  let text = buffer.toString("utf8");
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const delimiter = detectDelimiter(text);
  const lines = splitCsvLines(text);
  if (!lines.length) {
    throw Object.assign(new Error(IMPORT_EMPTY_FILE), { status: 400 });
  }
  const headers = parseCsvLine(lines[0], delimiter).map((h) => sanitizeCellText(h).trim()).filter(Boolean);
  if (!headers.length) {
    throw Object.assign(new Error(IMPORT_EMPTY_FILE), { status: 400 });
  }
  const rows: ParsedTable["rows"] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = parseCsvLine(lines[i], delimiter);
    const cells: Record<string, string> = {};
    let any = false;
    headers.forEach((header, index) => {
      const value = sanitizeCellText(cols[index] ?? "");
      cells[header] = value;
      if (value) any = true;
    });
    if (any) {
      rows.push({ rowNumber: i + 1, cells });
      if (rows.length > IMPORT_MAX_ROWS) {
        throw Object.assign(new Error(IMPORT_TOO_MANY_ROWS), { status: 400 });
      }
    }
  }
  return { headers, rows };
}

function detectDelimiter(text: string): ";" | "," {
  const first = text.split(/\r?\n/).find((line) => line.trim()) ?? "";
  const semis = (first.match(/;/g) ?? []).length;
  const commas = (first.match(/,/g) ?? []).length;
  return semis >= commas ? ";" : ",";
}

function splitCsvLines(text: string): string[] {
  const lines: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
        current += ch;
      }
      continue;
    }
    if (!inQuotes && (ch === "\n" || ch === "\r")) {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      if (current.trim()) lines.push(current);
      current = "";
      continue;
    }
    current += ch;
  }
  if (current.trim()) lines.push(current);
  return lines;
}

function parseCsvLine(line: string, delimiter: ";" | ","): string[] {
  const out: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (!inQuotes && ch === delimiter) {
      out.push(current);
      current = "";
      continue;
    }
    current += ch;
  }
  out.push(current);
  return out;
}

export function parseIsoOrPtDate(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (iso) return validYmd(+iso[1], +iso[2], +iso[3]);
  const pt = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  if (pt) return validYmd(+pt[3], +pt[2], +pt[1]);
  // Excel serial as plain number string
  if (/^\d+(\.\d+)?$/.test(value)) {
    const serial = Number(value);
    if (serial > 20000 && serial < 80000) {
      const d = excelSerialToDate(serial);
      return validYmd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    }
  }
  return null;
}

function validYmd(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
    return null;
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function parseMonthlyFeeCents(raw: string): number | null {
  let normalized = raw.replace(/€/g, "").replace(/\s/g, "").trim();
  if (!normalized) return null;
  if (normalized.includes(",") && normalized.includes(".")) {
    // 1.234,56 → 1234.56
    normalized = normalized.replace(/\./g, "").replace(",", ".");
  } else if (normalized.includes(",")) {
    normalized = normalized.replace(",", ".");
  }
  const euros = Number(normalized);
  if (!Number.isFinite(euros) || euros < 0) return null;
  const cents = Math.round(euros * 100);
  if (cents > MAX_CHARGE_AMOUNT_CENTS) return null;
  return cents;
}

export function parseStatus(raw: string | undefined, fallback: MemberStatus): MemberStatus {
  if (!raw?.trim()) return fallback;
  const key = stripDiacritics(raw).trim().toLowerCase();
  if (key === "ativo" || key === "active") return MemberStatus.ACTIVE;
  if (key === "pausado" || key === "paused") return MemberStatus.PAUSED;
  if (key === "saiu" || key === "left") return MemberStatus.LEFT;
  return fallback;
}

export function parseRegistrationMode(
  raw: string | undefined,
  fallback: RegistrationMode,
): RegistrationMode {
  if (!raw?.trim()) return fallback;
  const key = stripDiacritics(raw).trim().toLowerCase();
  if (
    key === "legacy" ||
    key === "anterior a app" ||
    key === "anterior à app" ||
    key.includes("anterior") ||
    key === "sem inscricao" ||
    key === "nao cobrar" ||
    key === "não cobrar"
  ) {
    return "LEGACY";
  }
  if (
    key === "charge" ||
    key === "cobrar" ||
    key === "com inscricao" ||
    key === "sim"
  ) {
    return "CHARGE";
  }
  if (key === "exempt" || key === "isento" || key === "isenta") return "EXEMPT";
  return fallback;
}

export function parseIsMember(raw: string | undefined): boolean {
  if (!raw?.trim()) return false;
  const key = stripDiacritics(raw).trim().toLowerCase();
  return key === "sim" || key === "s" || key === "1" || key === "true" || key === "yes";
}

export function splitList(raw: string | undefined): string[] {
  if (!raw?.trim()) return [];
  return raw
    .split(/[;,]/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function matchModalityIds(
  names: string[],
  catalog: ImportLookup["modalities"],
): { ids: string[]; names: string[]; missing: string[] } {
  const ids: string[] = [];
  const resolved: string[] = [];
  const missing: string[] = [];
  for (const name of names) {
    const key = normalizeHeader(name);
    const hit = catalog.find(
      (m) => normalizeHeader(m.name) === key || normalizeHeader(m.slug) === key,
    );
    if (!hit) {
      missing.push(name);
      continue;
    }
    if (!ids.includes(hit.id)) {
      ids.push(hit.id);
      resolved.push(hit.name);
    }
  }
  return { ids, names: resolved, missing };
}

export function matchMembershipPlanId(
  name: string | undefined,
  catalog: ImportLookup["membershipPlans"],
): string | undefined {
  if (!name?.trim()) return undefined;
  const key = normalizeHeader(name);
  return catalog.find((p) => normalizeHeader(p.name) === key)?.id;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function buildParsedAthleteRow(
  rowNumber: number,
  values: MappedRowValues,
  lookup: ImportLookup,
  defaults: {
    defaultRegistrationMode: RegistrationMode;
    defaultExemptReason?: string;
    defaultModalityIds: string[];
    defaultStatus: MemberStatus;
  },
): ParsedAthleteRow {
  const errors: string[] = [];
  const fullName = (values.fullName ?? "").trim();
  if (!fullName) errors.push("Falta o nome completo.");

  const email = values.email?.trim() || undefined;
  if (email && !EMAIL_RE.test(email)) errors.push("O email não é válido.");
  const guardianEmail = values.guardianEmail?.trim() || undefined;
  if (guardianEmail && !EMAIL_RE.test(guardianEmail)) {
    errors.push("O email do encarregado não é válido.");
  }

  let birthDate: string | undefined;
  if (values.birthDate?.trim()) {
    const parsed = parseIsoOrPtDate(values.birthDate);
    if (!parsed) errors.push("A data de nascimento é inválida (usa AAAA-MM-DD ou DD/MM/AAAA).");
    else birthDate = parsed;
  }

  let joinedAt: string | undefined;
  if (values.joinedAt?.trim()) {
    const parsed = parseIsoOrPtDate(values.joinedAt);
    if (!parsed) errors.push("A data de entrada é inválida (usa AAAA-MM-DD ou DD/MM/AAAA).");
    else joinedAt = parsed;
  }

  let monthlyFeeCents: number | undefined;
  if (values.monthlyFeeEur?.trim()) {
    const cents = parseMonthlyFeeCents(values.monthlyFeeEur);
    if (cents == null) errors.push("A mensalidade é inválida.");
    else monthlyFeeCents = cents;
  }

  const modalityTokens = splitList(values.modalities);
  const matched = matchModalityIds(modalityTokens, lookup.modalities);
  if (matched.missing.length) {
    errors.push(`Modalidade desconhecida: ${matched.missing.join(", ")}.`);
  }
  let modalityIds = matched.ids;
  let modalityNames = matched.names;
  if (!modalityIds.length && defaults.defaultModalityIds.length) {
    modalityIds = [...defaults.defaultModalityIds];
    modalityNames = lookup.modalities
      .filter((m) => modalityIds.includes(m.id))
      .map((m) => m.name);
  }
  if (!modalityIds.length) errors.push("Indica pelo menos uma modalidade.");

  const memberStatus = parseStatus(values.status, defaults.defaultStatus);
  const registrationMode = parseRegistrationMode(
    values.registrationMode,
    defaults.defaultRegistrationMode,
  );
  let exemptReason = values.exemptReason?.trim() || undefined;
  if (registrationMode === "EXEMPT") {
    exemptReason = exemptReason || defaults.defaultExemptReason?.trim() || undefined;
    if (!exemptReason) errors.push("A isenção da taxa de inscrição precisa de um motivo.");
  }

  const isMember = parseIsMember(values.isMember);
  if (isMember && !lookup.membershipEnabled) {
    errors.push("O módulo de sócios está desativado; não podes marcar Sócio = Sim.");
  }
  const memberNumber = values.memberNumber?.trim() || undefined;
  let membershipPlanId: string | undefined;
  if (isMember) {
    membershipPlanId = matchMembershipPlanId(values.membershipPlan, lookup.membershipPlans);
    if (values.membershipPlan?.trim() && !membershipPlanId) {
      errors.push(`Plano de quota desconhecido: ${values.membershipPlan.trim()}.`);
    }
  }

  const rawPhone = values.phone?.trim() || undefined;
  let phone: string | undefined;
  if (rawPhone) {
    if (!isValidPhone(rawPhone)) errors.push(INVALID_PHONE_MESSAGE);
    else phone = normalizePhone(rawPhone) ?? rawPhone;
  }

  const rawGuardianPhone = values.guardianPhone?.trim() || undefined;
  let guardianPhone: string | undefined;
  if (rawGuardianPhone) {
    if (!isValidPhone(rawGuardianPhone)) errors.push(INVALID_PHONE_MESSAGE);
    else guardianPhone = normalizePhone(rawGuardianPhone) ?? rawGuardianPhone;
  }

  const rawNif = values.nif?.trim() || undefined;
  let nif: string | undefined;
  if (rawNif) {
    if (!isValidPtNif(rawNif)) errors.push(INVALID_NIF_MESSAGE);
    else nif = normalizePtNif(rawNif) ?? rawNif;
  }

  if (
    lookup.paymentsEnabled &&
    monthlyFeeCents == null &&
    modalityIds.length
  ) {
    // Pricing is validated later with suggestedMonthly when available; flag empty modalities prices in service.
  }

  return {
    rowNumber,
    fullName: fullName || "(sem nome)",
    email,
    phone,
    nif,
    birthDate,
    joinedAt,
    modalityIds,
    modalityNames,
    memberStatus,
    monthlyFeeCents,
    registrationMode,
    exemptReason,
    isMember,
    memberNumber: isMember ? memberNumber : undefined,
    membershipPlanId,
    guardianName: values.guardianName?.trim() || undefined,
    guardianPhone,
    guardianEmail,
    address: values.address?.trim() || undefined,
    notes: values.notes?.trim() || undefined,
    errors,
  };
}
