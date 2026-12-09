import type { MemberStatus } from "@/lib/billing";
import { formatEuroDisplay } from "@/lib/billing-ui";

/** Registration (inscrição) of an athlete, derived by the API from its REGISTRATION charge. */
export type RegistrationStatus = "PAID" | "OWED" | "LEGACY" | "EXEMPT" | "NONE";

export type RegistrationFilter = "all" | "paid" | "owed" | "legacy" | "exempt" | "none";

export type RegistrationRow = {
  memberId: string;
  fullName: string;
  photoKey?: string | null;
  memberStatus: MemberStatus;
  joinedAt: string | null;
  modalities: Array<{ id: string; name: string }>;
  registrationStatus: RegistrationStatus;
  chargeId: string | null;
  amountCents: number;
  owedCents: number;
  paidAt: string | null;
  waiverReason: "LEGACY" | "OTHER" | null;
  waiverNote: string | null;
};

export type RegistrationSummary = {
  total: number;
  paid: number;
  owed: number;
  owedCents: number;
  legacy: number;
  exempt: number;
  none: number;
};

export type RegistrationListResponse = {
  items: RegistrationRow[];
  total: number;
  page: number;
  limit: number;
  status: RegistrationFilter;
  summary: RegistrationSummary;
};

/** Registration as returned in GET /api/admin/members/:id (athletes, payments on). */
export type MemberRegistration = {
  status: RegistrationStatus;
  chargeId: string | null;
  amountCents: number;
  owedCents: number;
  paidAt: string | null;
  waiverReason: "LEGACY" | "OTHER" | null;
  waiverNote: string | null;
};

export type BulkLegacyResult = {
  changed: Array<{ memberId: string; fullName: string }>;
  skipped: Array<{ memberId: string; fullName: string | null; reason: string }>;
};

export const REGISTRATION_STATUS_LABEL: Record<RegistrationStatus, string> = {
  PAID: "Paga",
  OWED: "Por pagar",
  LEGACY: "Anterior à app",
  EXEMPT: "Isenta",
  NONE: "Sem registo",
};

/** Tabs of /admin/inscritos, in order. */
export const REGISTRATION_TABS: ReadonlyArray<{ id: RegistrationFilter; label: string }> = [
  { id: "all", label: "Todos" },
  { id: "owed", label: "Por pagar" },
  { id: "paid", label: "Pagas" },
  { id: "legacy", label: "Anteriores à app" },
  { id: "exempt", label: "Isentas" },
  { id: "none", label: "Sem registo" },
];

/** Text that explains a badge to screen readers and in the tooltip. */
export function registrationBadgeDescription(
  status: RegistrationStatus,
  owedCents = 0,
  note?: string | null,
): string {
  switch (status) {
    case "PAID":
      return "Inscrição paga";
    case "OWED":
      return owedCents > 0
        ? `Inscrição por pagar: faltam ${formatEuroDisplay(owedCents)}`
        : "Inscrição por pagar";
    case "LEGACY":
      return "Inscrição anterior à app: paga antes de o clube usar esta aplicação, não é cobrada";
    case "EXEMPT":
      return note ? `Inscrição isenta: ${note}` : "Inscrição isenta, não é cobrada";
    default:
      return "Sem registo de inscrição";
  }
}

/**
 * Badge colours readable in light text on the dark admin. Each status also differs by its
 * words, so colour is never the only cue.
 */
export function registrationBadgeClass(status: RegistrationStatus): string {
  switch (status) {
    case "PAID":
      return "border-emerald-400/40 bg-emerald-500/10 text-emerald-100";
    case "OWED":
      return "border-amber-400/40 bg-amber-500/10 text-amber-100";
    case "LEGACY":
      return "border-sky-400/40 bg-sky-500/10 text-sky-100";
    case "EXEMPT":
      return "border-line-strong bg-white/5 text-cream/80";
    default:
      return "border-line bg-transparent text-muted";
  }
}

/** Badge text: «Por pagar · 25,00 €» keeps the amount visible without the tooltip. */
export function registrationBadgeText(status: RegistrationStatus, owedCents = 0): string {
  if (status === "OWED" && owedCents > 0) return `Por pagar · ${formatEuroDisplay(owedCents)}`;
  return REGISTRATION_STATUS_LABEL[status];
}

/** Row actions: what an admin may do with a registration. */
export function canMarkLegacy(status: RegistrationStatus, owedCents: number, amountCents: number): boolean {
  if (status === "NONE" || status === "EXEMPT") return true;
  // Por pagar without any payment yet (a partial payment is real money: never waive it).
  return status === "OWED" && owedCents === amountCents;
}

export function canUndoLegacy(status: RegistrationStatus): boolean {
  return status === "LEGACY";
}

export type RegistrationQuery = {
  status: RegistrationFilter;
  modalityId?: string;
  memberStatus?: "" | MemberStatus;
  search?: string;
  page?: number;
  limit?: number;
};

export function registrationListQuery(input: RegistrationQuery): string {
  const params = new URLSearchParams({ status: input.status });
  if (input.modalityId) params.set("modalityId", input.modalityId);
  if (input.memberStatus) params.set("memberStatus", input.memberStatus);
  if (input.search?.trim()) params.set("search", input.search.trim());
  if (input.page) params.set("page", String(input.page));
  if (input.limit) params.set("limit", String(input.limit));
  return params.toString();
}

/** Export of the current tab and filters (the API ignores paging for exports). */
export function registrationExportPath(format: "csv" | "pdf", input: RegistrationQuery): string {
  const params = new URLSearchParams(registrationListQuery({ ...input, page: undefined, limit: undefined }));
  return `/api/admin/registrations/export.${format}?${params}`;
}

const EXPORT_SLUG: Record<RegistrationFilter, string> = {
  all: "todos",
  paid: "pagas",
  owed: "por-pagar",
  legacy: "anteriores-a-app",
  exempt: "isentas",
  none: "sem-registo",
};

/** Same name the API sends, used if the Content-Disposition header is missing. */
export function registrationExportFilename(
  filter: RegistrationFilter,
  format: "csv" | "pdf",
  ymd: string,
): string {
  return `inscritos-${EXPORT_SLUG[filter]}-${ymd}.${format}`;
}

/** Today in Lisbon as YYYY-MM-DD. */
export function lisbonToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Lisbon",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Summary cards of /admin/inscritos. */
export function registrationCards(summary: RegistrationSummary | null): Array<{
  key: RegistrationFilter;
  label: string;
  value: string;
  detail?: string;
}> {
  const s = summary ?? { total: 0, paid: 0, owed: 0, owedCents: 0, legacy: 0, exempt: 0, none: 0 };
  return [
    { key: "all", label: "Total", value: String(s.total), detail: s.none ? `${s.none} sem registo` : undefined },
    { key: "paid", label: "Pagas", value: String(s.paid) },
    { key: "owed", label: "Por pagar", value: String(s.owed), detail: formatEuroDisplay(s.owedCents) },
    { key: "legacy", label: "Anteriores à app", value: String(s.legacy) },
    { key: "exempt", label: "Isentas", value: String(s.exempt) },
  ];
}

/** «Marcar selecionados como anteriores à app» confirmation. */
export function bulkLegacyConfirmText(count: number): string {
  const who = count === 1 ? "1 atleta" : `${count} atletas`;
  return `Marcar ${who} como «Anterior à app»? A inscrição passa a não ser cobrada e não é registado nenhum pagamento. Inscrições já pagas ou com pagamentos parciais ficam como estão.`;
}

/** Result of the bulk action in one sentence, plus the skipped names with their reason. */
export function bulkLegacyResultText(result: BulkLegacyResult): { summary: string; skipped: string[] } {
  const changed = result.changed.length;
  const skipped = result.skipped.length;
  const parts = [changed === 1 ? "1 atleta marcado como anterior à app" : `${changed} atletas marcados como anteriores à app`];
  if (skipped) parts.push(skipped === 1 ? "1 ignorado" : `${skipped} ignorados`);
  return {
    summary: `${parts.join(", ")}.`,
    skipped: result.skipped.map((s) => `${s.fullName ?? "Atleta"}: ${s.reason}`),
  };
}

/** Toggle one id in the selection; `all` selects / clears every id of the page. */
export function toggleSelection(selected: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(selected);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

export function toggleAllSelection(selected: ReadonlySet<string>, pageIds: string[]): Set<string> {
  const allSelected = pageIds.length > 0 && pageIds.every((id) => selected.has(id));
  const next = new Set(selected);
  for (const id of pageIds) {
    if (allSelected) next.delete(id);
    else next.add(id);
  }
  return next;
}

