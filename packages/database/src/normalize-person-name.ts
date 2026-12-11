/**
 * Normalize a person display name for loose matching (accents, case, spacing).
 * Used by HistoryFounderPerson migration backfill and tests — not for display.
 */
export function normalizePersonNameForMatch(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** Return the only candidate whose normalized name matches, or null (0 or 2+). */
export function pickUniqueNormalizedMatch<T extends { id: string; name: string }>(
  target: string | null | undefined,
  candidates: T[],
): T | null {
  const needle = normalizePersonNameForMatch(target ?? "");
  if (!needle) return null;
  const hits = candidates.filter(
    (c) => normalizePersonNameForMatch(c.name) === needle,
  );
  return hits.length === 1 ? hits[0]! : null;
}
