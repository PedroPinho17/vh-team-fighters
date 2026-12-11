import { Person, PersonRole } from "@vh/database";

export const HISTORY_FOUNDER_NOT_COACH =
  "Escolha um treinador da lista.";

/** Public / site-content resolved founder (photo via mediaUrl on the web). */
export type ResolvedHistoryFounder = {
  id: string;
  name: string;
  photoKey: string | null;
};

/** True when the person may be linked as club founder (must be a COACH). */
export function isCoachPerson(person: Pick<Person, "role"> | null | undefined): boolean {
  return person?.role === PersonRole.COACH;
}

/**
 * Public founder card / badge: only published coaches with publication consent.
 * Unpublished / deleted / non-coach → null (caller may fall back to legacy name text).
 */
export function toPublicFounder(
  person: Pick<Person, "id" | "name" | "photoKey" | "role" | "published" | "publicationConsent"> | null | undefined,
): ResolvedHistoryFounder | null {
  if (!person || !isCoachPerson(person)) return null;
  if (!person.published || !person.publicationConsent) return null;
  return {
    id: person.id,
    name: person.name,
    photoKey: person.photoKey ?? null,
  };
}

/** Display name: resolved founder name, else legacy free-text. */
export function founderDisplayName(
  founder: ResolvedHistoryFounder | null,
  legacyName: string | null | undefined,
): string | null {
  if (founder?.name.trim()) return founder.name.trim();
  const legacy = legacyName?.trim();
  return legacy || null;
}
