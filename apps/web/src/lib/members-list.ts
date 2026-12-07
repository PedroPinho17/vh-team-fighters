/** List-refresh helpers for /admin/atletas and /admin/socios (MembersGrid). */

export type MembersGridMode = "athlete" | "member";

export type PaymentListFilter = "all" | "paid" | "unpaid";

export const PAYMENT_FILTERS: Array<{ id: PaymentListFilter; label: string }> = [
  { id: "all", label: "Todos" },
  { id: "paid", label: "Pagaram" },
  { id: "unpaid", label: "Em falta" },
];

export function memberListQuery(input: {
  type: MembersGridMode;
  page: number;
  limit: number;
  status?: string;
  planId?: string;
  search?: string;
  period: string;
  paymentStatus: PaymentListFilter;
}): string {
  const params = new URLSearchParams({
    type: input.type,
    page: String(input.page),
    limit: String(input.limit),
    period: input.period,
    paymentStatus: input.paymentStatus,
  });
  if (input.status) params.set("status", input.status);
  if (input.planId) params.set("planId", input.planId);
  if (input.search?.trim()) params.set("search", input.search.trim());
  return params.toString();
}

/** CSV/PDF of the rows matching the current Todos / Pagaram / Em falta filter. */
export function memberExportPath(
  input: Omit<Parameters<typeof memberListQuery>[0], "page" | "limit"> & {
    format: "csv" | "pdf";
  },
): string {
  const params = new URLSearchParams(
    memberListQuery({ ...input, page: 1, limit: 1 }),
  );
  params.delete("page");
  params.delete("limit");
  params.set("format", input.format);
  return `/api/admin/members/export?${params}`;
}

export function memberExportFallbackName(
  type: MembersGridMode,
  paymentStatus: PaymentListFilter,
  period: string,
  format: "csv" | "pdf",
): string {
  const who = type === "member" ? "socios" : "atletas";
  const slug = paymentStatus === "paid" ? "pagantes" : paymentStatus === "unpaid" ? "em-falta" : "todos";
  return `${who}-${slug}-${period}.${format}`;
}

/** Checkbox toggle for the multi-modality selector. */
export function toggleModalityId(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
}

/** How long a just-created / just-edited row stays highlighted. */
export const HIGHLIGHT_MS = 6000;

/**
 * Rows to show after a save: the fresh page, with the highlighted member pinned first
 * when it is not on it (the list is sorted by name, so a new record may live on another
 * page or be hidden by the active filters). Otherwise its fresh row replaces nothing.
 */
export function withHighlightedRow<T extends { id: string }>(items: T[], highlighted: T | null): T[] {
  if (!highlighted || items.some((m) => m.id === highlighted.id)) return items;
  return [highlighted, ...items];
}

/** Page to show after a record left the current page (archive / delete). */
export function pageAfterRemoval(page: number, rowsLeftOnPage: number): number {
  return rowsLeftOnPage === 0 && page > 1 ? page - 1 : page;
}

/** pt-PT confirmation banner text. */
export function savedMessage(
  mode: MembersGridMode,
  action: "created" | "updated" | "archived" | "deleted",
  fullName: string,
): string {
  const noun = mode === "athlete" ? "Atleta" : "Sócio";
  switch (action) {
    case "created":
      return `${noun} «${fullName}» criado e destacado na lista.`;
    case "updated":
      return `Alterações a «${fullName}» guardadas.`;
    case "archived":
      return `«${fullName}» arquivado (estado «Saiu»), porque tem histórico financeiro.`;
    case "deleted":
      return `«${fullName}» removido.`;
  }
}

/** DELETE /api/admin/members/:id answers { ok: true } when it deleted, the row when it archived. */
export function removalOutcome(response: unknown): "archived" | "deleted" {
  return response && typeof response === "object" && "ok" in response ? "deleted" : "archived";
}

/** Detail drawer lists must never call .map on a non-array (bad API payload → empty UI). */
export function asDetailList<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

/** Open debt from the detail payload; non-numbers become 0 so the drawer does not crash. */
export function asOpenDebtCents(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}
