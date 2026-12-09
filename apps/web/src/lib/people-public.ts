import type { PersonModalityRef } from "./people-form";

export type PublicPersonModality = PersonModalityRef & { slug: string };

export type PublicPerson = {
  id: string;
  name: string;
  bio: string;
  role?: string;
  photoKey?: string | null;
  weightKg?: number | null;
  titles?: string[];
  featuredOnHome?: boolean | null;
  modalityId?: string | null;
  primaryModalityId?: string | null;
  modalityIds?: string[];
  modalities?: PublicPersonModality[];
  /** Legacy single name resolved on the home page before multi-modality API. */
  modalityName?: string | null;
};

/** Modalities for display: API list (principal first) or legacy single name. */
export function displayPersonModalities(person: PublicPerson): PublicPersonModality[] {
  if (person.modalities?.length) return person.modalities;
  if (person.modalityName) {
    const id = person.primaryModalityId ?? person.modalityId ?? "legacy";
    return [{ id, name: person.modalityName, slug: "" }];
  }
  return [];
}

/** Modalities that have at least one person in the list (for filter chips). */
export function modalitiesWithPeople(
  people: PublicPerson[],
  catalog: Array<{ id: string; name: string; slug: string }>,
): Array<{ id: string; name: string; slug: string }> {
  const used = new Set<string>();
  for (const person of people) {
    for (const m of person.modalities ?? []) {
      if (m.slug) used.add(m.slug);
    }
    if (!person.modalities?.length && person.modalityId) {
      const hit = catalog.find((c) => c.id === person.modalityId);
      if (hit?.slug) used.add(hit.slug);
    }
  }
  return catalog.filter((m) => m.slug && used.has(m.slug));
}

/** Build a same-page filter href keeping `lang` and setting/clearing `modality`. */
export function peopleFilterHref(
  path: string,
  opts: { modality?: string | null; lang?: string | null },
): string {
  const params = new URLSearchParams();
  if (opts.lang) params.set("lang", opts.lang);
  if (opts.modality) params.set("modality", opts.modality);
  const q = params.toString();
  return q ? `${path}?${q}` : path;
}
