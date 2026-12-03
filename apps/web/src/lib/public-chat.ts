/** Pure helpers for the isolated public chat widget (testable without DOM). */

export type PublicChatTurn = {
  role: "user" | "assistant";
  content: string;
};

export type PublicChatApiResult =
  | { ok: true; reply: string }
  | { ok: false; status: number; message: string };

export const PUBLIC_CHAT_QUICK_QUESTIONS = [
  "Que modalidades existem?",
  "Onde fica o ginásio?",
  "Como faço uma inscrição?",
] as const;

export const PUBLIC_CHAT_RATE_LIMIT_MSG =
  "Recebemos demasiados pedidos. Tenta novamente dentro de alguns minutos.";

export const PUBLIC_CHAT_UNAVAILABLE_MSG =
  "O chat público está temporariamente indisponível.";

export const PUBLIC_CHAT_GENERIC_ERROR_MSG =
  "Não foi possível obter resposta. Tenta novamente ou visita /contactos.";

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

/** Keep at most the last `max` turns for the API payload. */
export function trimChatHistory(history: PublicChatTurn[], max = 6): PublicChatTurn[] {
  if (history.length <= max) return history;
  return history.slice(-max);
}

export function messageForPublicChatStatus(status: number, bodyMessage?: string): string {
  if (status === 429) return bodyMessage?.trim() || PUBLIC_CHAT_RATE_LIMIT_MSG;
  if (status === 503) return PUBLIC_CHAT_UNAVAILABLE_MSG;
  return bodyMessage?.trim() || PUBLIC_CHAT_GENERIC_ERROR_MSG;
}

export async function postPublicChat(opts: {
  message: string;
  history: PublicChatTurn[];
  locale?: "pt" | "en" | "es" | "fr";
  fetchImpl?: typeof fetch;
}): Promise<PublicChatApiResult> {
  const fetchFn = opts.fetchImpl ?? fetch;
  const res = await fetchFn("/api/public/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: opts.message,
      history: trimChatHistory(opts.history),
      ...(opts.locale ? { locale: opts.locale } : {}),
    }),
  });

  let body: { reply?: string; message?: string | string[] } | null = null;
  try {
    body = (await res.json()) as { reply?: string; message?: string | string[] };
  } catch {
    body = null;
  }

  if (!res.ok) {
    const raw = body?.message;
    const text = Array.isArray(raw) ? raw.join(" ") : raw;
    return {
      ok: false,
      status: res.status,
      message: messageForPublicChatStatus(res.status, text),
    };
  }

  const reply = typeof body?.reply === "string" ? body.reply.trim() : "";
  if (!reply) {
    return { ok: false, status: res.status, message: PUBLIC_CHAT_GENERIC_ERROR_MSG };
  }
  return { ok: true, reply };
}

export type ChatSegment = { text: string; bold: boolean };

/**
 * Split an assistant reply into plain / bold segments for React to render as text and
 * <strong> (never HTML). Only `**bold**` is understood; leftover Markdown markers the
 * model may still emit (heading hashes, stray asterisks) are dropped from the text.
 */
export function parseChatInline(text: string): ChatSegment[] {
  const cleaned = text
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^(\s*)[*+]\s+/gm, "$1- ");
  const segments: ChatSegment[] = [];
  const re = /\*\*([^*\n]+?)\*\*/g;
  let last = 0;
  for (let m = re.exec(cleaned); m; m = re.exec(cleaned)) {
    if (m.index > last) segments.push({ text: cleaned.slice(last, m.index), bold: false });
    segments.push({ text: m[1], bold: true });
    last = m.index + m[0].length;
  }
  if (last < cleaned.length) segments.push({ text: cleaned.slice(last), bold: false });
  return segments
    .map((s) => (s.bold ? s : { ...s, text: s.text.replace(/\*{1,3}/g, "") }))
    .filter((s) => s.text.length > 0);
}
