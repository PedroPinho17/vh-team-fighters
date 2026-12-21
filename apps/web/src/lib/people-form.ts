/** Helpers for the admin «Lutadores / Treinadores» modality multi-select and titles. */

import { formatNumber } from "@/lib/format";

export type PersonModalityRef = { id: string; name: string; slug?: string };

export type PersonMilestone = {
  id: string;
  year: number;
  title: string;
  detail?: string | null;
  highlight: boolean;
  sortOrder: number;
};

export type PersonCredential = {
  id: string;
  title: string;
  issuer?: string | null;
  year?: number | null;
  sortOrder: number;
};

/** Inclusive upper bound for career years (current calendar year + 1). */
export function maxCareerYear(now = new Date()): number {
  return now.getFullYear() + 1;
}

/** Career / Percurso / Graduações / CV apply only to trainers in the admin form. */
export function isPeopleCoachRole(role: string | null | undefined): boolean {
  return role === "COACH";
}

/** Athletes (Função = Lutador): Percurso only — no career data, credentials or CV. */
export function isPeopleAthleteRole(role: string | null | undefined): boolean {
  return role === "FIGHTER";
}

/** Empty string → null; otherwise a finite number or null if invalid. */
export function parseOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

/** Basename of a storage key (`cvs/uuid.pdf` → `uuid.pdf`). */
export function mediaKeyBasename(key: string | null | undefined): string {
  if (!key) return "";
  const parts = key.replace(/\\/g, "/").split("/");
  return parts[parts.length - 1] || key;
}

/** Format a byte size for CV display (pt-PT). */
export function formatPdfBytes(bytes: number): string {
  if (bytes < 1024) return `${formatNumber(bytes, { locale: "pt", maximumFractionDigits: 0 })} B`;
  if (bytes < 1024 * 1024) {
    const kb = bytes / 1024;
    return `${formatNumber(kb, {
      locale: "pt",
      maximumFractionDigits: kb < 10 ? 1 : 0,
    })} KB`;
  }
  const mb = bytes / (1024 * 1024);
  return `${formatNumber(mb, { locale: "pt", maximumFractionDigits: 1 })} MB`;
}

/**
 * Swap an item one step in a list for reorder APIs.
 * Returns null when the move is out of bounds; otherwise the new list (caller maps to sortOrder).
 */
export function moveListItem<T extends { id: string }>(
  items: T[],
  id: string,
  dir: -1 | 1,
): T[] | null {
  const index = items.findIndex((item) => item.id === id);
  const target = index + dir;
  if (index < 0 || target < 0 || target >= items.length) return null;
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** Move an item from one index to another (drag-and-drop). */
export function moveListItemAt<T>(items: T[], from: number, to: number): T[] | null {
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= items.length ||
    to >= items.length
  ) {
    return null;
  }
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/** Build `{ id, sortOrder }` payload from the current list order. */
export function reorderPayload<T extends { id: string }>(items: T[]): { id: string; sortOrder: number }[] {
  return items.map((item, i) => ({ id: item.id, sortOrder: i }));
}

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
