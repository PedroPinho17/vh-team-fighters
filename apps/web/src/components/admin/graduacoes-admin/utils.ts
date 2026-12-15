import { isHexColor } from "@vh/shared";
import type { RankRef } from "@/lib/graduacoes-admin";
import type { SessionDetail, ResultsRow } from "./types";

export const SELECT_CLASS =
  "h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60";

/** Filters of the athletes list (modality, search and rank: «all», «none» or an id). */
export function athletesQuery(modalityId: string, q: string, rankId: string): URLSearchParams {
  const params = new URLSearchParams({ modalityId });
  if (q.trim()) params.set("search", q.trim());
  if (rankId === "none") params.set("rankId", "none");
  else if (rankId !== "all") params.set("rankId", rankId);
  return params;
}

/** Results form of a session: each candidate's outcome, with the target rank as the default award. */
export function resultsFormFromSession(detail: SessionDetail): ResultsRow[] {
  return detail.candidates.map((c) => ({
    memberId: c.memberId,
    outcome: c.outcome === "PENDING" ? "PENDING" : c.outcome,
    awardedRankId: c.awardedRank?.id ?? c.targetRank?.id ?? "",
    notes: c.notes ?? "",
  }));
}

/** Results sent to the API: a rank only for those who passed, empty notes as null. */
export function resultsRequestRows(rows: ResultsRow[]) {
  return rows.map((r) => ({
    memberId: r.memberId,
    outcome: r.outcome,
    awardedRankId: r.outcome === "PASSED" ? r.awardedRankId || null : null,
    notes: r.notes.trim() || null,
  }));
}

/** Errors of the rank (level) form. */
export function rankFormErrors(form: { name: string; colorHex: string }): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!form.name.trim()) errors.name = "Indica o nome do nível.";
  if (!isHexColor(form.colorHex)) errors.colorHex = "Usa um código de cor com 6 dígitos.";
  return errors;
}

/** Rank ids in their new order after moving one up (-1) or down (1); null when it cannot move. */
export function reorderedRankIds(ranks: RankRef[], rank: RankRef, direction: -1 | 1): string[] | null {
  const ordered = [...ranks].sort((a, b) => a.sortOrder - b.sortOrder);
  const index = ordered.findIndex((r) => r.id === rank.id);
  const swap = ordered[index + direction];
  if (!swap) return null;
  ordered[index] = swap;
  ordered[index + direction] = rank;
  return ordered.map((r) => r.id);
}
