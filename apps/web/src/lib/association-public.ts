import type { AssociationPost } from "@/lib/site-content";

export const ASSOCIATION_CATEGORY_QUICK_PICKS = [
  "Noite temática",
  "Ementa",
  "Atividade",
  "Novidade",
] as const;

/** Legacy enum keys still stored in older rows. */
const LEGACY_SECTION: Record<string, AssociationSection> = {
  NOITE_TEMATICA: "nights",
  EMENTA: "menus",
  ATIVIDADE: "activities",
  NOVIDADE: "news",
};

export type AssociationSection = "nights" | "menus" | "activities" | "news" | "other";

function normalizedCategoryKey(category: string | null | undefined): string {
  return (category ?? "").trim().toLowerCase();
}

export function associationPostSection(
  category: AssociationPost["category"],
): AssociationSection {
  const raw = (category ?? "").trim();
  if (!raw) return "other";
  if (LEGACY_SECTION[raw]) return LEGACY_SECTION[raw];

  const key = normalizedCategoryKey(raw);
  if (key === "noite temática" || key === "noite tematica" || key.includes("noite")) {
    return "nights";
  }
  if (key === "ementa" || key === "menu") return "menus";
  if (key === "atividade" || key === "actividade") return "activities";
  if (key === "novidade" || key === "novidades") return "news";
  return "other";
}

export function groupAssociationPosts(posts: AssociationPost[]): Record<AssociationSection, AssociationPost[]> {
  const buckets: Record<AssociationSection, AssociationPost[]> = {
    nights: [],
    menus: [],
    activities: [],
    news: [],
    other: [],
  };
  for (const post of posts) {
    buckets[associationPostSection(post.category)].push(post);
  }
  return buckets;
}

type CategoryCopy = {
  categories: Record<string, string>;
};

/** Public badge label; null when category is empty. */
export function associationCategoryPublicLabel(
  category: AssociationPost["category"],
  copy: CategoryCopy,
): string | null {
  const raw = (category ?? "").trim();
  if (!raw) return null;
  const fromLegacy = copy.categories[raw];
  if (fromLegacy) return fromLegacy;
  return raw;
}

/** Admin list label (legacy enum + free text). */
export function associationCategoryAdminLabel(category: AssociationPost["category"]): string {
  const raw = (category ?? "").trim();
  if (!raw) return "—";
  const legacy: Record<string, string> = {
    NOITE_TEMATICA: "Noite temática",
    EMENTA: "Ementa",
    ATIVIDADE: "Atividade",
  };
  return legacy[raw] ?? raw;
}

/** Split posts with an eventDate into upcoming (≥ today) and past (< today). */
export function splitAssociationPostsByDate(
  posts: AssociationPost[],
  todayYmd: string,
): { upcoming: AssociationPost[]; past: AssociationPost[] } {
  const upcoming: AssociationPost[] = [];
  const past: AssociationPost[] = [];
  for (const post of posts) {
    const date = post.eventDate?.trim();
    if (!date) {
      past.push(post);
      continue;
    }
    if (date >= todayYmd) upcoming.push(post);
    else past.push(post);
  }
  upcoming.sort((a, b) => (a.eventDate ?? "").localeCompare(b.eventDate ?? ""));
  past.sort((a, b) => (b.eventDate ?? "").localeCompare(a.eventDate ?? ""));
  return { upcoming, past };
}