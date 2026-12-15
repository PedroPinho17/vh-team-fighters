import { formatPersonTitles, resolvePrimaryModalityId } from "@/lib/people-form";
import type { PersonRole, Person } from "./types";

export const CONSENT_REQUIRED =
  "Para publicar este perfil, marca «Autorização para publicação»: só se publicam o nome, a fotografia e a biografia de quem o autorizou.";

export const PRIMARY_REQUIRED = "Indica a modalidade principal.";

export function emptyForm(nextOrder = 1) {
  return {
    role: "FIGHTER" as PersonRole,
    name: "",
    bio: "",
    weightKg: "",
    titles: "",
    sortOrder: String(nextOrder),
    published: false,
    publicationConsent: false,
    consentRecordedAt: null as string | null,
    featuredOnHome: false,
    modalityIds: [] as string[],
    primaryModalityId: "",
    yearsExperience: "",
    rank: "",
    foundedYear: "",
    championsSinceYear: "",
  };
}

export const SELECT_CLASS =
  "h-11 rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60";

export function roleLabel(role: PersonRole) {
  return role === "COACH" ? "Treinador" : "Lutador";
}

export function personFormFrom(p: Person) {
  const modalityIds =
    p.modalityIds?.length
      ? [...p.modalityIds]
      : p.modalities?.length
        ? p.modalities.map((m) => m.id)
        : p.modalityId || p.primaryModalityId
          ? [p.primaryModalityId ?? p.modalityId!]
          : [];
  const primaryModalityId = resolvePrimaryModalityId(
    modalityIds,
    p.primaryModalityId ?? p.modalityId ?? "",
  );
  return {
    role: p.role,
    name: p.name,
    bio: p.bio,
    weightKg: p.weightKg != null ? String(p.weightKg) : "",
    titles: formatPersonTitles(p.titles),
    sortOrder: String(p.sortOrder ?? 0),
    published: p.published,
    publicationConsent: p.publicationConsent === true,
    consentRecordedAt: p.publicationConsent ? (p.publicationConsentAt ?? null) : null,
    featuredOnHome: p.featuredOnHome === true,
    modalityIds,
    primaryModalityId,
    yearsExperience: p.yearsExperience != null ? String(p.yearsExperience) : "",
    rank: p.rank ?? "",
    foundedYear: p.foundedYear != null ? String(p.foundedYear) : "",
    championsSinceYear: p.championsSinceYear != null ? String(p.championsSinceYear) : "",
  };
}

/** People of one role marked «Mostrar na página inicial». */
export function countFeatured(people: Person[], role: PersonRole): number {
  return people.filter((p) => p.role === role && p.featuredOnHome).length;
}
