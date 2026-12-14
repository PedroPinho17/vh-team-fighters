/** Pure helpers for the isolated public chat widget (testable without DOM). */

import { safeSources, type AssistantSource } from "@/lib/assistant-sources";
import { safeChatHref } from "@/lib/public-chat-rich";

export type PublicChatTurn = {
  role: "user" | "assistant";
  content: string;
  /** Document pages the reply cites (shown under it, never sent back as history). */
  sources?: AssistantSource[];
};

/** What went wrong, so the widget can pick localised copy and decide on a retry button. */
export type PublicChatErrorKind = "busy" | "daily" | "unavailable" | "invalid" | "generic";

export type PublicChatApiResult =
  | { ok: true; reply: string; sources?: AssistantSource[] }
  | {
      ok: false;
      status: number;
      message: string;
      kind: PublicChatErrorKind;
      /** Worth offering «Tentar outra vez» (transient failure). */
      retryable: boolean;
    };

export const PUBLIC_CHAT_QUICK_QUESTIONS = [
  "Que modalidades existem?",
  "Onde fica o ginásio?",
  "Como faço uma inscrição?",
] as const;

export const PUBLIC_CHAT_RATE_LIMIT_MSG =
  "Há demasiados pedidos neste momento. Espera um pouco e tenta outra vez.";

export const PUBLIC_CHAT_DAILY_MSG =
  "O assistente atingiu o limite de hoje. Volta amanhã ou contacta o clube em /contactos.";

export const PUBLIC_CHAT_UNAVAILABLE_MSG =
  "O assistente está temporariamente indisponível. Contacta o clube em /contactos.";

export const PUBLIC_CHAT_GENERIC_ERROR_MSG =
  "Não consegui responder agora. Tenta outra vez daqui a pouco.";

/** Server accepts up to this many characters per history turn. */
export const PUBLIC_CHAT_HISTORY_CHARS = 1200;

/** Widget only on public pages when the module flag is on — never under /admin. */
export function shouldShowPublicChatWidget(
  publicChatEnabled: boolean,
  pathname: string | null | undefined,
): boolean {
  if (!publicChatEnabled) return false;
  const path = pathname ?? "";
  if (path === "/admin" || path.startsWith("/admin/")) return false;
  return true;
}

/** Keep at most the last `max` turns for the API payload, each within the server limit. */
export function trimChatHistory(history: PublicChatTurn[], max = 6): PublicChatTurn[] {
  const recent = history.length <= max ? history : history.slice(-max);
  // Only role and content: the API refuses any other field.
  return recent.map((turn) => ({
    role: turn.role,
    content:
      turn.content.length > PUBLIC_CHAT_HISTORY_CHARS ? turn.content.slice(0, PUBLIC_CHAT_HISTORY_CHARS) : turn.content,
  }));
}

/** Map an API failure (status + optional `code` from the body) to a kind. */
export function classifyPublicChatError(status: number, code?: string): PublicChatErrorKind {
  if (status === 503) return "unavailable";
  if (status === 429) return code === "DAILY_CAP" ? "daily" : "busy";
  if (status === 400 || status === 422) return "invalid";
  return "generic";
}

export function messageForPublicChatStatus(status: number, bodyMessage?: string, code?: string): string {
  const kind = classifyPublicChatError(status, code);
  if (kind === "busy") return PUBLIC_CHAT_RATE_LIMIT_MSG;
  if (kind === "daily") return PUBLIC_CHAT_DAILY_MSG;
  if (kind === "unavailable") return PUBLIC_CHAT_UNAVAILABLE_MSG;
  if (kind === "invalid") return bodyMessage?.trim() || PUBLIC_CHAT_GENERIC_ERROR_MSG;
  // Provider/internal wording («fornecedor de IA…») is not shown to visitors.
  return PUBLIC_CHAT_GENERIC_ERROR_MSG;
}

export async function postPublicChat(opts: {
  message: string;
  history: PublicChatTurn[];
  locale?: "pt" | "en" | "es" | "fr";
  fetchImpl?: typeof fetch;
}): Promise<PublicChatApiResult> {
  const fetchFn = opts.fetchImpl ?? fetch;
  let res: Response;
  try {
    res = await fetchFn("/api/public/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: opts.message,
        history: trimChatHistory(opts.history),
        ...(opts.locale ? { locale: opts.locale } : {}),
      }),
    });
  } catch {
    // Offline / connection dropped: transient, worth a retry.
    return {
      ok: false,
      status: 0,
      message: PUBLIC_CHAT_GENERIC_ERROR_MSG,
      kind: "generic",
      retryable: true,
    };
  }

  let body: { reply?: string; sources?: unknown; message?: string | string[]; code?: string } | null = null;
  try {
    body = (await res.json()) as { reply?: string; sources?: unknown; message?: string | string[]; code?: string };
  } catch {
    body = null;
  }

  if (!res.ok) {
    const raw = body?.message;
    const text = Array.isArray(raw) ? raw.join(" ") : raw;
    const kind = classifyPublicChatError(res.status, body?.code);
    return {
      ok: false,
      status: res.status,
      message: messageForPublicChatStatus(res.status, text, body?.code),
      kind,
      retryable: kind === "busy" || kind === "generic",
    };
  }

  const reply = typeof body?.reply === "string" ? body.reply.trim() : "";
  if (!reply) {
    return {
      ok: false,
      status: res.status,
      message: PUBLIC_CHAT_GENERIC_ERROR_MSG,
      kind: "generic",
      retryable: true,
    };
  }
  const sources = safeSources(body?.sources);
  return sources.length ? { ok: true, reply, sources } : { ok: true, reply };
}

export type ChatSegment = { text: string; bold: boolean; /** Safe link target (see safeChatHref). */ href?: string };

/**
 * Split an assistant reply into plain / bold / link segments for React to render as text,
 * <strong> and <a> (never HTML). Only `**bold**` and `[text](link)` are understood; a link
 * whose target is not safe (javascript:, data:, http:, «//host») keeps only its text; leftover Markdown markers the
 * model may still emit (heading hashes, stray asterisks) are dropped from the text.
 */
export function parseChatInline(text: string): ChatSegment[] {
  const cleaned = text
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^(\s*)[*+]\s+/gm, "$1- ");
  const segments: ChatSegment[] = [];
  const re = /\*\*([^*\n]+?)\*\*|\[([^\]\n]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  for (let m = re.exec(cleaned); m; m = re.exec(cleaned)) {
    if (m.index > last) segments.push({ text: cleaned.slice(last, m.index), bold: false });
    if (m[1] !== undefined) {
      segments.push({ text: m[1], bold: true });
    } else {
      const href = safeChatHref(m[3]);
      const label = m[2].replace(/\*\*/g, "");
      segments.push(href ? { text: label, bold: false, href } : { text: label, bold: false });
    }
    last = m.index + m[0].length;
  }
  if (last < cleaned.length) segments.push({ text: cleaned.slice(last), bold: false });
  return segments
    .map((s) => (s.bold ? s : { ...s, text: s.text.replace(/\*{1,3}/g, "") }))
    .filter((s) => s.text.length > 0);
}

export type ChatBlock =
  | { type: "paragraph"; lines: ChatSegment[][] }
  | { type: "list"; ordered: boolean; items: ChatSegment[][] };

const BULLET_RE = /^\s*[-*•+]\s+(\S.*)$/;
const ORDERED_RE = /^\s*\d{1,2}[.)]\s+(\S.*)$/;

/**
 * Safe minimal Markdown subset for assistant replies: paragraphs, `-`/`*` and `1.` lists,
 * **bold** and line breaks. Everything stays text (React escapes it). A list with a single
 * item is shown as a normal sentence, so a one-line answer never starts with a lone dash.
 */
export function parseChatBlocks(text: string): ChatBlock[] {
  const blocks: ChatBlock[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;

  const flushParagraph = () => {
    if (!paragraph.length) return;
    blocks.push({ type: "paragraph", lines: paragraph.map((l) => parseChatInline(l)) });
    paragraph = [];
  };
  const flushList = () => {
    if (!list) return;
    if (list.items.length === 1) {
      blocks.push({ type: "paragraph", lines: [parseChatInline(list.items[0])] });
    } else {
      blocks.push({ type: "list", ordered: list.ordered, items: list.items.map((i) => parseChatInline(i)) });
    }
    list = null;
  };

  for (const rawLine of text.replace(/\r\n?/g, "\n").split("\n")) {
    const line = rawLine.replace(/^\s{0,3}#{1,6}\s+/, "").trimEnd();
    if (!line.trim()) {
      flushParagraph();
      flushList();
      continue;
    }
    const bullet = BULLET_RE.exec(line);
    const ordered = bullet ? null : ORDERED_RE.exec(line);
    const match = bullet ?? ordered;
    if (match) {
      flushParagraph();
      const isOrdered = !bullet;
      if (list && list.ordered !== isOrdered) flushList();
      if (!list) list = { ordered: isOrdered, items: [] };
      list.items.push(match[1].trim());
      continue;
    }
    flushList();
    paragraph.push(line.trim());
  }
  flushParagraph();
  flushList();
  return blocks.filter((b) => (b.type === "paragraph" ? b.lines.some((l) => l.length) : b.items.length > 0));
}