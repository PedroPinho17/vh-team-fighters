import { hashSourceText } from "../content-translations/content-hash";
import type { PushPayload } from "./push.constants";
import type { PublicPushKind } from "./public-push.constants";

export const PUBLIC_PUSH_LOCALES = ["pt", "en", "es", "fr"] as const;
export type PublicPushLocale = (typeof PUBLIC_PUSH_LOCALES)[number];

export function parsePushLocale(raw: unknown): PublicPushLocale {
  return PUBLIC_PUSH_LOCALES.includes(raw as PublicPushLocale) ? (raw as PublicPushLocale) : "pt";
}

const LANG_TAG: Record<PublicPushLocale, string> = {
  pt: "pt-PT",
  en: "en-GB",
  es: "es-ES",
  fr: "fr-FR",
};

const KIND_LABEL: Record<PublicPushKind, Record<PublicPushLocale, string>> = {
  event: { pt: "Novo evento", en: "New event", es: "Nuevo evento", fr: "Nouvel événement" },
  news: { pt: "Notícia", en: "News", es: "Noticia", fr: "Actualité" },
  association: { pt: "Associação", en: "Association", es: "Asociación", fr: "Association" },
};

const TIME_ZONE = "Europe/Lisbon";

/** The item as the worker reads it (Portuguese, as written in the backoffice). */
export type AnnouncedContent =
  | { kind: "event"; id: string; title: string; date: Date; location: string | null; description: string | null }
  | { kind: "news"; id: string; title: string; slug: string; excerpt: string | null; body: string }
  | {
      kind: "association";
      id: string;
      title: string;
      eventDate: Date | null;
      eventTimeLabel: string | null;
      description: string | null;
    };

/** Stored translation of one field (ContentTranslation row). */
export type StoredTranslation = { field: string; value: string; source: string; sourceHash: string };

/**
 * Same rule as the public site (ContentTranslationResolver), from stored rows only: a manual
 * translation wins; a DeepL one counts while the Portuguese it came from is unchanged; else
 * Portuguese. The worker never calls DeepL itself.
 */
export function translatedField(pt: string | null, rows: StoredTranslation[], field: string): string | null {
  if (!pt) return pt;
  const row = rows.find((r) => r.field === field);
  if (row?.value && row.source === "manual") return row.value;
  if (row?.value && row.source === "deepl" && row.sourceHash === hashSourceText(pt)) return row.value;
  return pt;
}

/** Plain text of a Markdown body, enough for a notification line. */
export function plainText(markdown: string): string {
  return markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/[*_~`]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function formatDateTime(date: Date, locale: PublicPushLocale): string {
  return new Intl.DateTimeFormat(LANG_TAG[locale], {
    timeZone: TIME_ZONE,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatDay(date: Date, locale: PublicPushLocale): string {
  return new Intl.DateTimeFormat(LANG_TAG[locale], {
    timeZone: TIME_ZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(date);
}

function join(parts: Array<string | null | undefined>, sep = " · "): string {
  return parts.map((p) => p?.trim()).filter(Boolean).join(sep);
}

/**
 * The notification for one item in one language. `rows` are the item's stored translations
 * in that language (ignored for pt). Length limits are applied later (clampPayload).
 */
export function buildPublicPushPayload(
  content: AnnouncedContent,
  locale: PublicPushLocale,
  rows: StoredTranslation[] = [],
): PushPayload {
  const tr = (pt: string | null, field: string) => (locale === "pt" ? pt : translatedField(pt, rows, field));
  const label = KIND_LABEL[content.kind][locale];
  const title = `${label}: ${tr(content.title, "title") ?? content.title}`;
  const lang = LANG_TAG[locale];
  const tag = `vh-${content.kind}-${content.id}`;

  if (content.kind === "event") {
    return {
      title,
      body: join([formatDateTime(content.date, locale), tr(content.location, "location")]),
      url: `/eventos/${encodeURIComponent(content.id)}`,
      tag,
      lang,
    };
  }
  if (content.kind === "news") {
    const excerpt = tr(content.excerpt, "excerpt");
    return {
      title,
      body: excerpt?.trim() || plainText(tr(content.body, "body") ?? ""),
      url: `/noticias/${encodeURIComponent(content.slug)}`,
      tag,
      lang,
    };
  }
  const when = join([
    content.eventDate ? formatDay(content.eventDate, locale) : null,
    tr(content.eventTimeLabel, "eventTimeLabel"),
  ]);
  const description = content.description ? plainText(tr(content.description, "description") ?? "") : "";
  return {
    title,
    body: join([when, description], " — "),
    url: "/associacao#eventos",
    tag,
    lang,
  };
}
