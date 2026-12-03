/**
 * Human-readable fields translated on public CMS responses.
 * Slugs, URLs, emails, phones, prices, dates and ids are never in these lists.
 * Pages, modalities and FAQ are served together by GET /api/public/site-content.
 */
export const HOME_TEXT_FIELDS = [
  "heroTitle",
  "heroSubtitle",
  "bodyText",
  "ctaPrimaryLabel",
  "ctaSecondaryLabel",
] as const;

export const SITE_TEXT_FIELDS = [
  "clubName",
  "footerSlogan",
  "defaultSeoTitle",
  "defaultSeoDescription",
  "label",
  "title",
  "intro",
  "bodyMarkdown",
  "seoTitle",
  "seoDescription",
  "name",
  "shortDescription",
  "description",
  "question",
  "answer",
  "category",
] as const;

export const SCHEDULE_TEXT_FIELDS = ["modality", "level", "note"] as const;

export const PEOPLE_TEXT_FIELDS = ["name", "bio", "titles"] as const;

export const EVENT_TEXT_FIELDS = ["title", "location", "description", "opponent", "result"] as const;

export const POST_TEXT_FIELDS = ["title", "excerpt", "body"] as const;

export const ASSOCIACAO_TEXT_FIELDS = [
  "hours",
  "clubName",
  "title",
  "eventTimeLabel",
  "description",
] as const;

export const SPONSOR_TEXT_FIELDS = ["name"] as const;

export const PLAN_TEXT_FIELDS = ["name", "description"] as const;

/** Pathname (no query) of a public CMS route, or null when the payload must stay untouched. */
export function publicTextFields(path: string): readonly string[] | null {
  const pathname = path.split("?")[0];
  if (pathname === "/api/public/home") return HOME_TEXT_FIELDS;
  if (pathname === "/api/public/site-content") return SITE_TEXT_FIELDS;
  if (pathname === "/api/public/schedule") return SCHEDULE_TEXT_FIELDS;
  if (pathname === "/api/public/people") return PEOPLE_TEXT_FIELDS;
  if (pathname === "/api/public/events" || pathname.startsWith("/api/public/events/")) {
    return EVENT_TEXT_FIELDS;
  }
  if (pathname === "/api/public/posts" || pathname.startsWith("/api/public/posts/")) {
    return POST_TEXT_FIELDS;
  }
  if (pathname === "/api/public/associacao") return ASSOCIACAO_TEXT_FIELDS;
  if (pathname === "/api/public/sponsors") return SPONSOR_TEXT_FIELDS;
  if (pathname === "/api/public/plans") return PLAN_TEXT_FIELDS;
  return null;
}
