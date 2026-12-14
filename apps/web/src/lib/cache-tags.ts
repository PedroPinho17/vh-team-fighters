/**
 * Next.js Data Cache tags for public site fetches.
 *
 * Tags never include the locale: `/api/public/home?lang=fr` and `?lang=pt` are separate
 * cache entries that share the tag `site-home`, so one revalidateTag clears all four
 * languages at once.
 */
export const SITE_TAGS = [
  "site-home",
  "site-settings",
  "contact",
  "modules",
  "people",
  "events",
  "posts",
  "faq",
  "plans",
  "sponsors",
  "associacao",
  "gallery",
  "schedule",
  "modalities",
  "pages",
  "history",
  "graduacoes",
  "nav",
] as const;

export type SiteTag = (typeof SITE_TAGS)[number];

export function isSiteTag(value: unknown): value is SiteTag {
  return typeof value === "string" && (SITE_TAGS as readonly string[]).includes(value);
}

/**
 * Safety net only. Admin saves revalidate by tag immediately; this bounds how long
 * out-of-band changes (scheduled posts, past events, a DeepL outage) can stay cached.
 */
export const PUBLIC_SAFETY_REVALIDATE_SECONDS = 300;

/** Public API routes and the tags of the content they return. */
const PATH_TAGS: Array<[prefix: string, tags: SiteTag[]]> = [
  ["/api/public/home", ["site-home"]],
  // One bundle: settings + CMS pages + modalities + FAQ.
  ["/api/public/site-content", ["site-settings", "pages", "modalities", "faq"]],
  ["/api/public/contact", ["contact"]],
  ["/api/public/modules", ["modules"]],
  // Visitor notifications: the topics on offer follow the modules (VAPID keys need a restart).
  ["/api/public/push", ["modules"]],
  ["/api/public/people", ["people"]],
  ["/api/public/events", ["events"]],
  ["/api/public/posts", ["posts"]],
  ["/api/public/plans", ["plans"]],
  ["/api/public/sponsors", ["sponsors"]],
  // Association info (hours, address, socials) lives in site settings.
  ["/api/public/associacao", ["associacao", "site-settings"]],
  ["/api/public/gallery", ["gallery"]],
  // Slots show modality names.
  ["/api/public/schedule", ["schedule", "modalities"]],
  ["/api/public/schedule-exceptions", ["schedule"]],
  ["/api/public/history", ["history"]],
  ["/api/public/graduations", ["graduacoes"]],
  // The menu also depends on modules and on whether pages have content: those saves
  // refresh it through their own tags (people/events/posts/gallery/sponsors/history/modules).
  [
    "/api/public/nav",
    [
      "nav",
      "modules",
      "history",
      "people",
      "events",
      "posts",
      "gallery",
      "sponsors",
      "graduacoes",
    ],
  ],
  ["/api/public/custom-pages", ["pages"]],
];

/** Tags for a public GET path (query and locale ignored). Unknown paths get none. */
export function publicTagsForPath(path: string): SiteTag[] {
  const pathname = path.split("?")[0];
  for (const [prefix, tags] of PATH_TAGS) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) return [...tags];
  }
  return [];
}

/** What each admin area must revalidate after a successful save / delete. */
export const ADMIN_AREA_TAGS = {
  home: ["site-home"],
  contact: ["contact"],
  settings: ["site-settings"],
  pages: ["pages"],
  modalities: ["modalities"],
  people: ["people"],
  events: ["events"],
  posts: ["posts"],
  faq: ["faq"],
  plans: ["plans"],
  sponsors: ["sponsors"],
  associacao: ["associacao"],
  gallery: ["gallery"],
  schedule: ["schedule"],
  history: ["history"],
  graduacoes: ["graduacoes", "nav"],
  // Public header menu (/admin/menu). Labels are also translated per language.
  menu: ["nav"],
  // Module flags hide/show whole sections, nav links and footer blocks.
  modules: [...SITE_TAGS],
} as const satisfies Record<string, readonly SiteTag[]>;
