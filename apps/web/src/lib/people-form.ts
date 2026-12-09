/** Helpers for the admin «Lutadores / Treinadores» modality multi-select and titles. */

export type PersonModalityRef = { id: string; name: string; slug?: string };

/**
 * Achievements / titles: one entry per line (never by comma).
 * Keeps stored sentences with commas as a single chip.
 */
export function parsePersonTitles(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/** Join stored titles for the admin textarea (one per line). */
export function formatPersonTitles(titles: string[] | null | undefined): string {
  return (titles ?? []).join("\n");
}

/** Toggle an id in the selection; returns a new unique list. */
export function togglePersonModalityId(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}

/**
 * After the selection changes, keep the principal valid:
 * - none selected → clear
 * - one selected → that one
 * - several → keep current if still selected, otherwise clear (caller must pick)
 */
export function resolvePrimaryModalityId(
  modalityIds: string[],
  currentPrimary: string | null | undefined,
): string {
  if (modalityIds.length === 0) return "";
  if (modalityIds.length === 1) return modalityIds[0];
  if (currentPrimary && modalityIds.includes(currentPrimary)) return currentPrimary;
  return "";
}

/** Modalities to show as chips in the admin list (principal first). */
export function personModalityChips(
  person: {
    modalities?: PersonModalityRef[] | null;
    modalityIds?: string[] | null;
    primaryModalityId?: string | null;
    modalityId?: string | null;
  },
  catalog: PersonModalityRef[],
): PersonModalityRef[] {
  if (person.modalities?.length) return person.modalities;
  const primary = person.primaryModalityId ?? person.modalityId ?? null;
  const ids = person.modalityIds?.length
    ? person.modalityIds
    : primary
      ? [primary]
      : [];
  const byId = new Map(catalog.map((m) => [m.id, m]));
  const ordered =
    primary && ids.includes(primary)
      ? [primary, ...ids.filter((id) => id !== primary)]
      : ids;
  return ordered
    .map((id) => byId.get(id))
    .filter((m): m is PersonModalityRef => Boolean(m));
}
