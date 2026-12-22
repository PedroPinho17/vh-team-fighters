import type { AssociationPost } from "@/lib/site-content";
import { DATE_LOCALE, type PublicLocale } from "@/lib/locale";
import { addDaysYmd, lisbonTodayYmd, SCHEDULE_TIMEZONE } from "@/lib/schedule-week";
import { DEFAULT_BRAND_CONFIG, SITE_LIMIT_DEFAULTS } from "@vh/shared";

export const ASSOCIATION_CATEGORY_QUICK_PICKS = [
  "Noite temática",
  "Ementa",
  "Atividade",
  "Novidade",
] as const;

export type AssociationEventState = "today" | "tomorrow" | "soon";

export type NextAssociationEvent = {
  post: AssociationPost;
  state: AssociationEventState;
  daysLeft: number;
};

/** Dismissal value for the announcement bar: the event id (the next event shows it again). */
export function associationAnnouncementDismissKey(postId: string): string {
  return postId;
}

/** The countdown chip («Faltam X dias») shows from 14 days before the event. */
export const ASSOCIATION_COUNTDOWN_MAX_DAYS = 14;

/**
 * «Hoje», «Amanhã» or «Faltam {n} dias» (2 to 14 days); empty when the count is invalid,
 * past or further away. The bar and the featured card both use it, so they always agree.
 */
export function associationCountdownText(
  daysLeft: number,
  copy: { badgeToday: string; badgeTomorrow: string; badgeSoon: string },
): string {
  if (!Number.isFinite(daysLeft) || daysLeft < 0 || daysLeft > ASSOCIATION_COUNTDOWN_MAX_DAYS) return "";
  if (daysLeft === 0) return copy.badgeToday;
  if (daysLeft === 1) return copy.badgeTomorrow;
  return fillAssociationCopy(copy.badgeSoon, { n: daysLeft });
}

/**
 * Cookie holding the dismissed bar's key. A cookie (not localStorage) so the server already
 * knows whether to render the bar: it is never inserted after hydration, which would shift
 * the page (CLS).
 */
export const ASSOCIATION_DISMISS_COOKIE = "vh_assoc_dismissed";

/** Keep the dismissal long enough to outlast any announcement window. */
export const ASSOCIATION_DISMISS_MAX_AGE = 60 * 60 * 24 * 60;

/**
 * True when the cookie dismisses this event. Older cookies held `${postId}:${state}`;
 * they still dismiss the same event.
 */
export function isAssociationAnnouncementDismissed(
  cookieValue: string | null | undefined,
  postId: string,
): boolean {
  if (!cookieValue || !postId) return false;
  return cookieValue === associationAnnouncementDismissKey(postId) || cookieValue.startsWith(`${postId}:`);
}

/** Calendar noon UTC for a `YYYY-MM-DD` — same Lisbon calendar day in WET/WEST. */
export function associationYmdToUtcNoon(ymd: string): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
}

/**
 * Normalise association event dates from `YYYY-MM-DD`, ISO timestamps, or `Date`.
 * Returns null for empty/invalid values (never throws).
 */
export function parseAssociationEventDateInput(
  input: string | Date | null | undefined,
): Date | null {
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }
  if (typeof input !== "string") return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  const ymdOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (ymdOnly) {
    const d = associationYmdToUtcNoon(trimmed);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // ISO timestamps (and similar): use the leading calendar date when present.
  const leadingYmd = /^(\d{4}-\d{2}-\d{2})/.exec(trimmed);
  if (leadingYmd) {
    const d = associationYmdToUtcNoon(leadingYmd[1]);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Calendar day (`YYYY-MM-DD`) of an event date: the API may send a plain date or an ISO
 * timestamp (`2026-12-15T00:00:00.000Z`). Null when there is no valid date.
 */
export function associationEventYmd(input: string | null | undefined): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((input ?? "").trim());
  if (!match) return null;
  const [, y, m, d] = match;
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d), 12, 0, 0));
  if (
    date.getUTCFullYear() !== Number(y) ||
    date.getUTCMonth() !== Number(m) - 1 ||
    date.getUTCDate() !== Number(d)
  ) {
    return null;
  }
  return `${y}-${m}-${d}`;
}

/**
 * Whole calendar days from `fromYmd` to `toYmd`. Accepts plain dates and ISO timestamps
 * (only the calendar day counts); NaN when either side is not a valid date.
 */
export function daysBetweenYmd(fromYmd: string, toYmd: string): number {
  const from = associationEventYmd(fromYmd);
  const to = associationEventYmd(toYmd);
  if (!from || !to) return Number.NaN;
  return Math.round(
    (associationYmdToUtcNoon(to).getTime() - associationYmdToUtcNoon(from).getTime()) / 86_400_000,
  );
}

function eventStateFromDaysLeft(daysLeft: number): AssociationEventState {
  if (daysLeft <= 0) return "today";
  if (daysLeft === 1) return "tomorrow";
  return "soon";
}

/**
 * Nearest published association post with `eventDate` in `[today, today+daysBefore]`
 * on the Europe/Lisbon calendar (SiteSettings.associationBarDaysBefore, default 7;
 * 0 = bar off). Past the event day → `null`.
 */
export function getNextAssociationEvent(
  posts: AssociationPost[],
  now: Date = new Date(),
  daysBefore: number = SITE_LIMIT_DEFAULTS.associationBarDaysBefore,
): NextAssociationEvent | null {
  if (!(daysBefore > 0)) return null;
  const today = lisbonTodayYmd(now);
  const limit = addDaysYmd(today, daysBefore);
  const candidates = posts
    .filter((p) => p.published)
    .map((p) => ({ post: p, ymd: associationEventYmd(p.eventDate) }))
    .filter((c): c is { post: AssociationPost; ymd: string } => c.ymd !== null)
    .filter(({ ymd }) => ymd >= today && ymd <= limit)
    .sort((a, b) => {
      const byDate = a.ymd.localeCompare(b.ymd);
      if (byDate !== 0) return byDate;
      return (a.post.order ?? 0) - (b.post.order ?? 0);
    });

  const first = candidates[0];
  if (!first) return null;

  const daysLeft = daysBetweenYmd(today, first.ymd);
  return {
    post: first.post,
    state: eventStateFromDaysLeft(daysLeft),
    daysLeft,
  };
}

/**
 * Short month in words (`dez`, `dec`, `dic`, `déc`), without a final dot. Formatted on
 * its own: pt-PT writes day + short month together as numbers («21/12»).
 */
export function associationShortMonth(d: Date, locale: PublicLocale): string {
  return new Intl.DateTimeFormat(DATE_LOCALE[locale], { timeZone: SCHEDULE_TIMEZONE, month: "short" })
    .format(d)
    .replace(/\.$/, "");
}

/** Compact bar date: `sexta, 27 nov` (locale-aware, Lisbon). */
export function formatAssociationBarDate(
  eventDate: string,
  locale: PublicLocale,
): string {
  const d = parseAssociationEventDateInput(eventDate);
  if (!d) return "";
  const parts = new Intl.DateTimeFormat(DATE_LOCALE[locale], {
    timeZone: SCHEDULE_TIMEZONE,
    weekday: "short",
    day: "numeric",
  }).formatToParts(d);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value?.replace(/\.$/, "") ?? "";
  const weekday = get("weekday");
  const day = get("day");
  const month = associationShortMonth(d, locale);
  return `${weekday}, ${day} ${month}`.toLocaleLowerCase(DATE_LOCALE[locale]);
}

/** Full card date: weekday + day + month + year (locale-aware, Lisbon). */
export function formatAssociationEventDate(
  eventDate: string | Date,
  locale: PublicLocale,
): string {
  const d = parseAssociationEventDateInput(eventDate);
  if (!d) return "";
  try {
    return new Intl.DateTimeFormat(DATE_LOCALE[locale], {
      timeZone: SCHEDULE_TIMEZONE,
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(d);
  } catch {
    return "";
  }
}

/** Short weekday for the featured card (e.g. `Sexta-feira`). */
export function formatAssociationWeekday(
  eventDate: string,
  locale: PublicLocale,
): string {
  const d = parseAssociationEventDateInput(eventDate);
  if (!d) return "";
  try {
    return new Intl.DateTimeFormat(DATE_LOCALE[locale], {
      timeZone: SCHEDULE_TIMEZONE,
      weekday: "long",
    }).format(d);
  } catch {
    return "";
  }
}

/** `{ day: "27", month: "NOV" }` for the featured date box. */
export function associationEventDateBox(
  eventDate: string,
  locale: PublicLocale,
): { day: string; month: string } {
  const d = parseAssociationEventDateInput(eventDate);
  if (!d) return { day: "", month: "" };
  const day = new Intl.DateTimeFormat(DATE_LOCALE[locale], { timeZone: SCHEDULE_TIMEZONE, day: "numeric" }).format(d);
  const month = associationShortMonth(d, locale).toLocaleUpperCase(DATE_LOCALE[locale]);
  return { day, month };
}

/** First hour:minute found in a free-text time label, or null → all-day ICS. */
export function parseAssociationEventTime(
  eventTimeLabel?: string | null,
): { hour: number; minute: number } | null {
  if (!eventTimeLabel?.trim()) return null;
  const match = eventTimeLabel.match(/(\d{1,2})\s*(?:[:hH]|hours?)(?:\s*(\d{2}))?/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = match[2] ? Number(match[2]) : 0;
  if (!Number.isFinite(hour) || hour > 23 || minute > 59) return null;
  return { hour, minute };
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Escape TEXT values per RFC 5545. */
export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\n|\r/g, "\\n");
}

function icsStamp(date: Date = new Date()): string {
  return (
    date.getUTCFullYear() +
    pad2(date.getUTCMonth() + 1) +
    pad2(date.getUTCDate()) +
    "T" +
    pad2(date.getUTCHours()) +
    pad2(date.getUTCMinutes()) +
    pad2(date.getUTCSeconds()) +
    "Z"
  );
}

export type AssociationIcsInput = {
  /** Club in the calendar PRODID (useBrand() on the client); the default club when omitted. */
  clubName?: string | null;
  id: string;
  title: string;
  description?: string | null;
  location?: string | null;
  eventDate: string;
  eventTimeLabel?: string | null;
  now?: Date;
};

/**
 * Client-safe RFC 5545 `.ics` for an association event.
 * Timed when `eventTimeLabel` yields an hour; otherwise all-day (`VALUE=DATE`).
 */
/** PRODID segment: one line, no «//» separators, the default club when empty. */
function icsProductName(clubName: string | null | undefined): string {
  const name = (clubName ?? "").replace(/[\r\n/]+/g, " ").replace(/\s+/g, " ").trim();
  return name || DEFAULT_BRAND_CONFIG.clubName;
}

export function buildAssociationEventIcs(input: AssociationIcsInput): string {
  const ymd = input.eventDate.trim().replaceAll("-", "");
  const time = parseAssociationEventTime(input.eventTimeLabel);
  const uid = `assoc-${input.id}@vh-team-fighters`;
  const summary = escapeIcsText(input.title.trim() || "Evento");
  const description = escapeIcsText((input.description ?? "").trim());
  const location = escapeIcsText((input.location ?? "").trim());

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${icsProductName(input.clubName)}//Association//PT`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${icsStamp(input.now ?? new Date())}`,
  ];

  if (time) {
    const start = `${ymd}T${pad2(time.hour)}${pad2(time.minute)}00`;
    lines.push(`DTSTART;TZID=${SCHEDULE_TIMEZONE}:${start}`);
  } else {
    lines.push(`DTSTART;VALUE=DATE:${ymd}`);
  }

  lines.push(`SUMMARY:${summary}`);
  if (description) lines.push(`DESCRIPTION:${description}`);
  if (location) lines.push(`LOCATION:${location}`);
  lines.push("END:VEVENT", "END:VCALENDAR", "");

  return lines.join("\r\n");
}

/** Fill `{title}` / `{data}` / `{n}` placeholders in announcement copy. */
export function fillAssociationCopy(
  template: string,
  vars: {
    title?: string;
    data?: string;
    n?: number | string;
    clubName?: string;
    address?: string;
    name?: string;
  },
): string {
  let out = template;
  if (vars.title != null) out = out.replaceAll("{title}", vars.title);
  if (vars.data != null) out = out.replaceAll("{data}", vars.data);
  if (vars.n != null) out = out.replaceAll("{n}", String(vars.n));
  if (vars.clubName != null) out = out.replaceAll("{clubName}", vars.clubName);
  if (vars.address != null) out = out.replaceAll("{address}", vars.address);
  if (vars.name != null) out = out.replaceAll("{name}", vars.name);
  return out;
}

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