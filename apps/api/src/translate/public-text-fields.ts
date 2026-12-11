/**
 * Human-readable fields translated on public CMS responses.
 * Slugs, URLs, emails, phones, prices, dates and ids are never in these lists.
 * Proper names (club, people, sponsors) are never translated either: DeepL would
 * otherwise turn "VH Team Fighters" or a fighter's name into ordinary words.
 * A "parent.field" entry only matches `field` inside the `parent` object or array.
 * Pages, modalities and FAQ are served together by GET /api/public/site-content.
 */
export const HOME_TEXT_FIELDS = [
  "heroTitle",
  "heroSubtitle",
  "bodyText",
  "ctaPrimaryLabel",
  "ctaSecondaryLabel",
  "clubIntro",
  "clubHeading",
  "clubLinkLabel",
  "clubPillar1Title",
  "clubPillar1Text",
  "clubPillar2Title",
  "clubPillar2Text",
  "clubPillar3Title",
  "clubPillar3Text",
  "quickInfoCtaLabel",
] as const;

export const SITE_TEXT_FIELDS = [
  "footerSlogan",
  "defaultSeoTitle",
  "defaultSeoDescription",
  "label",
  "title",
  "intro",
  "bodyMarkdown",
  "seoTitle",
  "seoDescription",
  "modalities.name",
  "shortDescription",
  "description",
  "question",
  "answer",
  "category",
] as const;

export const SCHEDULE_TEXT_FIELDS = ["modality", "level", "note"] as const;

export const PEOPLE_TEXT_FIELDS = [
  "bio",
  "titles",
  "rank",
  "milestones.title",
  "milestones.detail",
  "credentials.title",
] as const;

export const EVENT_TEXT_FIELDS = ["title", "location", "description", "result"] as const;

export const POST_TEXT_FIELDS = ["title", "excerpt", "body"] as const;

export const ASSOCIACAO_TEXT_FIELDS = [
  "hours",
  "title",
  "eventTimeLabel",
  "description",
] as const;

export const PLAN_TEXT_FIELDS = ["name", "description"] as const;

/**
 * Photo descriptions (alt text). Album names are a `gallery_album` entity: the content
 * overlay translates `album.name` by album id, so this legacy list leaves them alone.
 */
export const GALLERY_TEXT_FIELDS = ["alt"] as const;

/** Titles and body copy only — years and founder/coach names stay as typed. */
export const HISTORY_TEXT_FIELDS = [
  "page.title",
  "page.intro",
  "page.bodyMarkdown",
  "page.seoTitle",
  "page.seoDescription",
  "milestones.title",
  "milestones.body",
] as const;

/** Menu labels (nav_item.label); keys and hrefs stay as typed. */
export const NAV_TEXT_FIELDS = ["label"] as const;

/** Custom page copy only — slug and blocks stay as typed (block translation is Prompt 10). */
export const CUSTOM_PAGE_TEXT_FIELDS = ["title", "intro", "seoTitle", "seoDescription"] as const;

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
  if (pathname === "/api/public/plans") return PLAN_TEXT_FIELDS;
  if (pathname === "/api/public/gallery") return GALLERY_TEXT_FIELDS;
  if (pathname === "/api/public/history") return HISTORY_TEXT_FIELDS;
  if (pathname === "/api/public/nav") return NAV_TEXT_FIELDS;
  if (
    pathname === "/api/public/custom-pages" ||
    pathname.startsWith("/api/public/custom-pages/")
  ) {
    return CUSTOM_PAGE_TEXT_FIELDS;
  }
  return null;
}
