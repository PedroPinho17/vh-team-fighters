/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  conversationTitle,
  readRecentConversations,
  recentConversationsKey,
  rememberConversation,
  RECENT_CONVERSATIONS_MAX,
  sameConversationTitle,
  writeRecentConversations,
  type RecentConversation,
} from "./admin-assistant-history";

const entry = (id: string, title: string, updatedAt = "2026-01-01T00:00:00.000Z"): RecentConversation => ({
  id,
  title,
  updatedAt,
});

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe("conversationTitle / sameConversationTitle", () => {
  it("collapses whitespace and cuts long questions", () => {
    expect(conversationTitle("  Quantos   atletas\n ativos?  ")).toBe("Quantos atletas ativos?");
    const long = conversationTitle("a".repeat(200));
    expect(long).toHaveLength(80);
    expect(long.endsWith("…")).toBe(true);
  });

  it("compares titles trimmed, case-insensitive and with collapsed whitespace", () => {
    expect(sameConversationTitle("  Quantos  Atletas? ", "quantos atletas?")).toBe(true);
    expect(sameConversationTitle("Quantos atletas?", "Quantos treinadores?")).toBe(false);
  });
});

describe("rememberConversation", () => {
  it("puts a new conversation first", () => {
    const list = rememberConversation([entry("a", "Primeira")], entry("b", "Segunda"));
    expect(list.map((c) => c.id)).toEqual(["b", "a"]);
  });

  it("replaces the entry with the same id and moves it to the top with the new date", () => {
    const list = [entry("a", "Primeira"), entry("b", "Segunda")];
    const next = rememberConversation(list, entry("b", "Segunda", "2026-02-01T00:00:00.000Z"));
    expect(next).toEqual([entry("b", "Segunda", "2026-02-01T00:00:00.000Z"), entry("a", "Primeira")]);
  });

  it("replaces an entry with the same question even under another id", () => {
    const list = [entry("a", "Quantos atletas?"), entry("b", "Outra")];
    const next = rememberConversation(list, entry("c", "  QUANTOS   atletas? "));
    expect(next.map((c) => c.id)).toEqual(["c", "b"]);
  });

  it("keeps at most the maximum", () => {
    const list = Array.from({ length: RECENT_CONVERSATIONS_MAX }, (_, i) => entry(`id${i}`, `Pergunta ${i}`));
    const next = rememberConversation(list, entry("new", "Nova"));
    expect(next).toHaveLength(RECENT_CONVERSATIONS_MAX);
    expect(next[0]!.id).toBe("new");
    expect(next.some((c) => c.id === `id${RECENT_CONVERSATIONS_MAX - 1}`)).toBe(false);
  });
});

describe("read / write", () => {
  it("round-trips per user and drops malformed entries", () => {
    writeRecentConversations("u1", [entry("a", "Primeira")]);
    expect(readRecentConversations("u1")).toEqual([entry("a", "Primeira")]);
    expect(readRecentConversations("u2")).toEqual([]);
    window.localStorage.setItem(recentConversationsKey("u3"), JSON.stringify([entry("x", "Ok"), { id: 1 }, null]));
    expect(readRecentConversations("u3")).toEqual([entry("x", "Ok")]);
  });

  it("returns nothing without a user, for invalid JSON or a non-list", () => {
    expect(readRecentConversations(null)).toEqual([]);
    window.localStorage.setItem(recentConversationsKey("u1"), "{nope");
    expect(readRecentConversations("u1")).toEqual([]);
    window.localStorage.setItem(recentConversationsKey("u1"), JSON.stringify({ a: 1 }));
    expect(readRecentConversations("u1")).toEqual([]);
  });

  it("does nothing without a user and survives a full storage", () => {
    writeRecentConversations(undefined, [entry("a", "x")]);
    expect(window.localStorage.length).toBe(0);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    expect(() => writeRecentConversations("u1", [entry("a", "x")])).not.toThrow();
  });
});
