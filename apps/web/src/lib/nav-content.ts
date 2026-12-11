import { publicGet } from "@/lib/api";
import type { PublicModules } from "@/lib/modules";
import type { NavContentFlags } from "@/lib/public-nav";

export type HistoryPayloadLike = {
  page?: { intro?: string | null; bodyMarkdown?: string | null } | null;
  foundedYear?: number | null;
  founderName?: string | null;
  founder?: { id?: string } | null;
  milestones?: unknown[] | null;
};

/** The history page has nothing to show: no milestones, no text and no founding data. */
export function historyIsEmpty(history: HistoryPayloadLike | null | undefined): boolean {
  if (!history) return true;
  return !(
    history.milestones?.length ||
    history.page?.intro?.trim() ||
    history.page?.bodyMarkdown?.trim() ||
    history.foundedYear ||
    history.founder?.id ||
    history.founderName?.trim()
  );
}

/**
 * List endpoint → "has items?". A failed request is unknown (undefined), which keeps the
 * link visible: an API blip must not make a page disappear from the menu.
 */
async function hasItems(path: string): Promise<boolean | undefined> {
  try {
    const list = await publicGet<unknown[]>(path);
    return Array.isArray(list) ? list.length > 0 : undefined;
  } catch {
    return undefined;
  }
}

async function historyHasContent(): Promise<boolean | undefined> {
  try {
    return !historyIsEmpty(await publicGet<HistoryPayloadLike>("/api/public/history"));
  } catch {
    return undefined;
  }
}

/**
 * Lightweight emptiness flags for the header / footer (sponsors: see `sponsorsFlag`).
 * Only modules that are on are fetched (the nav hides the others anyway); everything
 * runs in parallel and is served from the public data cache.
 */
async function graduacoesHasContent(): Promise<boolean | undefined> {
  try {
    const list = await publicGet<unknown[]>("/api/public/graduations");
    return Array.isArray(list) ? list.length > 0 : undefined;
  } catch {
    return undefined;
  }
}

export async function getNavContentFlags(modules: PublicModules): Promise<NavContentFlags> {
  const [coaches, fighters, posts, events, gallery, history, graduacoes] = await Promise.all([
    hasItems("/api/public/people?role=COACH"),
    hasItems("/api/public/people?role=FIGHTER"),
    modules.news ? hasItems("/api/public/posts") : undefined,
    modules.events ? hasItems("/api/public/events") : undefined,
    modules.gallery ? hasItems("/api/public/gallery") : undefined,
    modules.history ? historyHasContent() : undefined,
    graduacoesHasContent(),
  ]);
  return { coaches, fighters, posts, events, gallery, history, graduacoes };
}

/** Sponsors are fetched by the layout anyway: reuse that list for its flag. */
export function sponsorsFlag(modules: PublicModules, sponsorCount: number): boolean | undefined {
  return modules.sponsors ? sponsorCount > 0 : undefined;
}
