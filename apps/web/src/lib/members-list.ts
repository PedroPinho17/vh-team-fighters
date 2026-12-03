/** List-refresh helpers for /admin/atletas and /admin/socios (MembersGrid). */

export type MembersGridMode = "athlete" | "member";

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
