import type { PersonModalityRef } from "./people-form";

export type PublicPersonModality = PersonModalityRef & { slug: string };

export type PublicPersonMilestone = {
  id: string;
  year: number;
  title: string;
  detail?: string | null;
  highlight?: boolean;
  sortOrder?: number;
};

export type PublicPersonCredential = {
  id: string;
  title: string;
  issuer?: string | null;
  year?: number | null;
  sortOrder?: number;
};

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
  yearsExperience?: number | null;
  rank?: string | null;
  foundedYear?: number | null;
  championsSinceYear?: number | null;
  /** Public list exposes presence only — never the storage key. */
  hasCv?: boolean;
  milestones?: PublicPersonMilestone[];
  credentials?: PublicPersonCredential[];
};

/** True when the public coaches page should show a Percurso block under the profile card. */
export function hasCoachCareer(person: PublicPerson): boolean {
  if (person.role === "FIGHTER") return false;
  if ((person.milestones?.length ?? 0) > 0) return true;
  if ((person.credentials?.length ?? 0) > 0) return true;
  if (person.yearsExperience != null) return true;
  if (person.rank?.trim()) return true;
  if (person.foundedYear != null) return true;
  if (person.championsSinceYear != null) return true;
  if (person.hasCv) return true;
  return false;
}

/**
 * The manual order set in the backoffice (sortOrder ascending) wins; rows with the same
 * sortOrder fall back to the newest year first. The API already sends them in this order.
 */
export function sortCareerMilestones(
  milestones: PublicPersonMilestone[],
): PublicPersonMilestone[] {
  return [...milestones].sort((a, b) => {
    const order = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
    if (order !== 0) return order;
    return b.year - a.year;
  });
}

/** Athlete Percurso: above this many milestones the list starts collapsed. */
export const FIGHTER_TIMELINE_COLLAPSE_ABOVE = 5;
/** How many of the most recent milestones stay visible while collapsed. */
export const FIGHTER_TIMELINE_VISIBLE = 4;
/** Biographies longer than this (characters) start clamped to 4 lines. */
export const FIGHTER_BIO_CLAMP_CHARS = 320;

/**
 * Athlete Percurso order: oldest year first. Inside one year the array order (the
 * backoffice manual order sent by the API) is kept: Array#sort is stable.
 */
export function fighterTimeline(
  milestones: PublicPersonMilestone[] | null | undefined,
): PublicPersonMilestone[] {
  return [...(milestones ?? [])].sort((a, b) => a.year - b.year);
}

export type FighterTimelineView = {
  /** Milestones to render, oldest first. */
  shown: PublicPersonMilestone[];
  /** Whether the list is long enough to offer the expand / collapse toggle. */
  collapsible: boolean;
  /** Milestones hidden while collapsed (0 when expanded or short). */
  hiddenCount: number;
  /** Year of the oldest milestone (for «desde AAAA»), or null when empty. */
  firstYear: number | null;
  total: number;
};

/** More than 5 milestones: collapsed shows the 4 most recent; expanded shows all. */
export function fighterTimelineView(
  timeline: PublicPersonMilestone[],
  expanded: boolean,
): FighterTimelineView {
  const total = timeline.length;
  const collapsible = total > FIGHTER_TIMELINE_COLLAPSE_ABOVE;
  const shown = collapsible && !expanded ? timeline.slice(-FIGHTER_TIMELINE_VISIBLE) : timeline;
  return {
    shown,
    collapsible,
    hiddenCount: total - shown.length,
    firstYear: total ? timeline[0].year : null,
    total,
  };
}

/** Consecutive milestones in the same year show the year label only once. */
export function showTimelineYear(shown: PublicPersonMilestone[], index: number): boolean {
  return index === 0 || shown[index - 1].year !== shown[index].year;
}

/** True when the biography should start clamped with «Ler biografia completa». */
export function isLongFighterBio(bio: string | null | undefined): boolean {
  return (bio ?? "").trim().length > FIGHTER_BIO_CLAMP_CHARS;
}

/** Fills `{n}`, `{k}` and `{year}` placeholders in a UI copy template. */
export function fillCopy(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}

/** Credentials in admin display order (sortOrder ASC). */
export function sortCareerCredentials(
  credentials: PublicPersonCredential[],
): PublicPersonCredential[] {
  return [...credentials].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
}

/** `Issuer · year`, omitting empty parts. */
export function credentialMetaLine(credential: PublicPersonCredential): string {
  const parts: string[] = [];
  const issuer = credential.issuer?.trim();
  if (issuer) parts.push(issuer);
  if (credential.year != null) parts.push(String(credential.year));
  return parts.join(" · ");
}

/** Public CV download URL (absolute when `apiBase` is set). */
export function publicPersonCvUrl(personId: string, apiBase = ""): string {
  const base = apiBase.replace(/\/$/, "");
  return `${base}/api/public/people/${encodeURIComponent(personId)}/cv`;
}

/** Layout mode for public lutadores / coaches lists (and filter results). */
export type PeopleLayoutMode = "featured" | "pair" | "grid";

export function peopleLayoutMode(count: number): PeopleLayoutMode {
  if (count <= 0) return "grid";
  if (count === 1) return "featured";
  if (count === 2) return "pair";
  return "grid";
}

/** Outer grid / wrapper classes for the roster (equal-height cards when grid). */
export function peopleRosterClass(count: number): string {
  const mode = peopleLayoutMode(count);
  if (mode === "featured") return "mt-12 mx-auto w-full max-w-[880px]";
  if (mode === "pair") return "mt-12 mx-auto grid w-full max-w-3xl gap-6 sm:grid-cols-2";
  return "mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3";
}

/** Fill `{modality}` in empty-filter copy. */
export function peopleEmptyFiltered(template: string, modalityName: string): string {
  return template.replaceAll("{modality}", modalityName);
}

/**
 * Home card snippet: prefer the first achievement, otherwise a cleaned bio
 * (no inline `•` dumps). Empty when neither is usable.
 */
export function homePersonSnippet(person: {
  bio?: string | null;
  titles?: string[] | null;
}): string {
  const title = (person.titles ?? []).map((t) => t.trim()).find(Boolean);
  if (title) return title;
  const bio = (person.bio ?? "").trim();
  if (!bio) return "";
  const chunks = bio
    .split(/\s*[•·]\s*|\n+/)
    .map((part) => part.trim())
    .filter(Boolean);
  return chunks[0] ?? bio;
}

/** Home card modalities: athletes show only the principal, coaches at most 3 (never "+N"). */
export function homeCardModalities(person: PublicPerson): string[] {
  const names = displayPersonModalities(person)
    .map((m) => m.name.trim())
    .filter(Boolean);
  return names.slice(0, person.role === "COACH" ? 3 : 1);
}

export type HomeCardHighlight = { kind: "title" | "founder" | "bio"; text: string };

/**
 * Bottom line of a home card: the first title; otherwise, for the founder,
 * "Fundador do clube em {year}"; otherwise the first sentence of the bio.
 */
export function homeCardHighlight(
  person: { bio?: string | null; titles?: string[] | null },
  opts: { isFounder?: boolean; foundedYear?: number | null; founderTemplate: string },
): HomeCardHighlight | null {
  const title = (person.titles ?? []).map((t) => t.trim()).find(Boolean);
  if (title) return { kind: "title", text: title };
  if (opts.isFounder && opts.foundedYear != null) {
    return { kind: "founder", text: opts.founderTemplate.replaceAll("{year}", String(opts.foundedYear)) };
  }
  const chunk = homePersonSnippet({ bio: person.bio });
  if (!chunk) return null;
  const sentence = chunk.match(/^(.+?[.!?])(\s|$)/)?.[1] ?? chunk;
  return { kind: "bio", text: sentence.trim() };
}

/** Modalities for display: API list (principal first) or legacy single name. */
export function displayPersonModalities(person: PublicPerson): PublicPersonModality[] {
  if (person.modalities?.length) return person.modalities;
  if (person.modalityName) {
    const id = person.primaryModalityId ?? person.modalityId ?? "legacy";
    return [{ id, name: person.modalityName, slug: "" }];
  }
  return [];
}

/**
 * Prefer the localized modality name from the site catalog (same as filters /
 * Modalidades). Falls back to the person payload name (usually pt) when missing.
 */
export function localizePersonModalities(
  person: PublicPerson,
  catalog: Array<{ id: string; name: string; slug: string }>,
): PublicPersonModality[] {
  const byId = new Map(catalog.map((m) => [m.id, m]));
  const bySlug = new Map(catalog.filter((m) => m.slug).map((m) => [m.slug, m]));
  return displayPersonModalities(person).map((m) => {
    const hit = byId.get(m.id) ?? (m.slug ? bySlug.get(m.slug) : undefined);
    if (!hit) return m;
    return { id: m.id, name: hit.name, slug: hit.slug || m.slug };
  });
}

/** Apply localizePersonModalities to every person (cards + filters stay in sync). */
export function withLocalizedModalities<T extends PublicPerson>(
  people: T[],
  catalog: Array<{ id: string; name: string; slug: string }>,
): T[] {
  return people.map((p) => {
    const modalities = localizePersonModalities(p, catalog);
    return {
      ...p,
      modalities,
      modalityName: modalities[0]?.name ?? p.modalityName,
    };
  });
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
  opts: { modality?: string | null; lang?: string | null; atleta?: string | null },
): string {
  const params = new URLSearchParams();
  if (opts.lang) params.set("lang", opts.lang);
  if (opts.modality) params.set("modality", opts.modality);
  if (opts.atleta) params.set("atleta", opts.atleta);
  const q = params.toString();
  return q ? `${path}?${q}` : path;
}

/** Strip lightweight markdown markers for plain-text card summaries. */
export function stripMarkdownLite(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^>\s?/gm, "")
    .replace(/^[-*+]\s+/gm, "")
    .replace(/^\d+\.\s+/gm, "")
    .replace(/(\*\*|__)(.*?)\1/g, "$2")
    .replace(/(\*|_)(.*?)\1/g, "$2")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * First sentence of a bio for fighter cards: plain text, never cuts mid-word.
 * Falls back to the full cleaned text when no sentence end is found.
 */
export function firstBioSentence(bio: string | null | undefined): string {
  const plain = stripMarkdownLite(bio ?? "");
  if (!plain) return "";
  const match = plain.match(/^(.+?[.!?])(\s|$)/);
  if (match?.[1]) return match[1].trim();
  // No terminator — keep whole text, but avoid orphan partial words if truncated elsewhere.
  return plain;
}

/** Anchor of a person's profile on /coaches or /lutadores (e.g. /coaches#pessoa-<id>). */
export function personAnchorId(personId: string): string {
  return `pessoa-${personId}`;
}
