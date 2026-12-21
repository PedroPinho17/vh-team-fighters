/**
 * «Conversas recentes» of the backoffice assistant, per user and per device. Only the question
 * that opened each conversation is kept (never the answers, which carry names and amounts); the
 * open conversation itself stays in sessionStorage, as before.
 */
export type RecentConversation = { id: string; title: string; updatedAt: string };

export const RECENT_CONVERSATIONS_MAX = 6;
const TITLE_MAX = 80;

export function recentConversationsKey(userId: string): string {
  return `vh-admin-assistant-recent:${userId}`;
}

function isRecent(value: unknown): value is RecentConversation {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return typeof v.id === "string" && typeof v.title === "string" && typeof v.updatedAt === "string";
}

export function readRecentConversations(userId: string | null | undefined): RecentConversation[] {
  if (!userId || typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(recentConversationsKey(userId)) ?? "[]") as unknown;
    return Array.isArray(parsed) ? parsed.filter(isRecent).slice(0, RECENT_CONVERSATIONS_MAX) : [];
  } catch {
    return [];
  }
}

export function conversationTitle(question: string): string {
  const clean = question.replace(/\s+/g, " ").trim();
  return clean.length > TITLE_MAX ? `${clean.slice(0, TITLE_MAX - 1)}…` : clean;
}

/** Same question for the list: trimmed, case-insensitive, whitespace collapsed. */
export function sameConversationTitle(a: string, b: string): boolean {
  const norm = (text: string) => text.replace(/\s+/g, " ").trim().toLocaleLowerCase("pt-PT");
  return norm(a) === norm(b);
}

/**
 * Puts the conversation first (new or updated), keeping at most RECENT_CONVERSATIONS_MAX. An
 * entry with the same id or the same question replaces the old one, so asking again or
 * reopening a conversation moves it to the top instead of listing it twice.
 */
export function rememberConversation(
  list: readonly RecentConversation[],
  entry: RecentConversation,
): RecentConversation[] {
  const rest = list.filter((c) => c.id !== entry.id && !sameConversationTitle(c.title, entry.title));
  return [entry, ...rest].slice(0, RECENT_CONVERSATIONS_MAX);
}

export function writeRecentConversations(userId: string | null | undefined, list: readonly RecentConversation[]): void {
  if (!userId || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(recentConversationsKey(userId), JSON.stringify(list));
  } catch {
    // Storage full or disabled: the list just is not kept.
  }
}
