import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  PUBLIC_CHAT_QUICK_QUESTIONS,
  PUBLIC_CHAT_RATE_LIMIT_MSG,
  PUBLIC_CHAT_UNAVAILABLE_MSG,
  messageForPublicChatStatus,
  postPublicChat,
  shouldShowPublicChatWidget,
  parseChatInline,
  trimChatHistory,
} from "./public-chat";

describe("shouldShowPublicChatWidget", () => {
  it("hides when public_chat is off", () => {
    expect(shouldShowPublicChatWidget(false, "/")).toBe(false);
    expect(shouldShowPublicChatWidget(false, "/contactos")).toBe(false);
  });

  it("hides on /admin routes even when enabled", () => {
    expect(shouldShowPublicChatWidget(true, "/admin")).toBe(false);
    expect(shouldShowPublicChatWidget(true, "/admin/modulos")).toBe(false);
    expect(shouldShowPublicChatWidget(true, "/admin/membros")).toBe(false);
  });

  it("shows on public pages when enabled", () => {
    expect(shouldShowPublicChatWidget(true, "/")).toBe(true);
    expect(shouldShowPublicChatWidget(true, "/inscricoes")).toBe(true);
    expect(shouldShowPublicChatWidget(true, "/modalidades")).toBe(true);
  });
});

describe("trimChatHistory / quick questions", () => {
  it("keeps only the last 6 turns", () => {
    const turns = Array.from({ length: 8 }, (_, i) => ({
      role: (i % 2 === 0 ? "user" : "assistant") as "user" | "assistant",
      content: `m${i}`,
    }));
    expect(trimChatHistory(turns, 6).map((t) => t.content)).toEqual([
      "m2",
      "m3",
      "m4",
      "m5",
      "m6",
      "m7",
    ]);
  });

  it("exposes three starter questions in pt-PT", () => {
    expect(PUBLIC_CHAT_QUICK_QUESTIONS).toHaveLength(3);
    expect(PUBLIC_CHAT_QUICK_QUESTIONS.join(" ")).toMatch(/modalidades|ginásio|inscrição/i);
  });
});

describe("postPublicChat / status messages", () => {
  it("maps 429 and 503 to clear pt-PT copy", () => {
    expect(messageForPublicChatStatus(429)).toBe(PUBLIC_CHAT_RATE_LIMIT_MSG);
    expect(messageForPublicChatStatus(503)).toBe(PUBLIC_CHAT_UNAVAILABLE_MSG);
    expect(messageForPublicChatStatus(503, "LLM_API_KEY em falta")).toBe(
      PUBLIC_CHAT_UNAVAILABLE_MSG,
    );
  });

  it("returns reply on success and handles 429 / 503 from API", async () => {
    const okFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ reply: "Temos Muay Thai." }),
    });
    await expect(
      postPublicChat({ message: "Que modalidades existem?", history: [], fetchImpl: okFetch }),
    ).resolves.toEqual({ ok: true, reply: "Temos Muay Thai." });
    expect(okFetch).toHaveBeenCalledWith(
      "/api/public/chat",
      expect.objectContaining({ method: "POST" }),
    );

    const limited = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({ message: PUBLIC_CHAT_RATE_LIMIT_MSG }),
    });
    await expect(
      postPublicChat({ message: "teste", history: [], fetchImpl: limited }),
    ).resolves.toEqual({
      ok: false,
      status: 429,
      message: PUBLIC_CHAT_RATE_LIMIT_MSG,
    });

    const unavailable = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({ message: "Assistente de IA não configurado (LLM_API_KEY em falta)." }),
    });
    const result = await postPublicChat({
      message: "teste",
      history: [],
      fetchImpl: unavailable,
    });
    expect(result).toEqual({
      ok: false,
      status: 503,
      message: PUBLIC_CHAT_UNAVAILABLE_MSG,
    });
    expect(JSON.stringify(result)).not.toMatch(/LLM_API_KEY/);
  });
});

describe("PublicChatWidget source safety", () => {
  it("never uses dangerouslySetInnerHTML and stays off admin layout", () => {
    const widgetPath = path.join(__dirname, "../components/public-chat-widget.tsx");
    const layoutPath = path.join(__dirname, "../app/(site)/layout.tsx");
    const adminLayoutPath = path.join(__dirname, "../app/admin/(panel)/layout.tsx");
    const widget = readFileSync(widgetPath, "utf8");
    const siteLayout = readFileSync(layoutPath, "utf8");
    const adminLayout = readFileSync(adminLayoutPath, "utf8");

    expect(widget).not.toMatch(/dangerouslySetInnerHTML/);
    expect(widget).toMatch(/shouldShowPublicChatWidget/);
    expect(widget).toContain("t(locale).assistant.title");
    expect(widget).toMatch(/newConversation/);
    expect(widget).toMatch(/chat-scrollbar/);
    expect(widget).toMatch(/Escape/);
    expect(siteLayout).toMatch(/PublicChatWidget/);
    expect(siteLayout).toMatch(/modules\.public_chat/);
    expect(adminLayout).not.toMatch(/PublicChatWidget|public-chat-widget/);
  });
});

describe("parseChatInline", () => {
  it("turns **bold** into bold segments and keeps the rest as plain text", () => {
    expect(parseChatInline("Treinos à **segunda** e **quarta**.")).toEqual([
      { text: "Treinos à ", bold: false },
      { text: "segunda", bold: true },
      { text: " e ", bold: false },
      { text: "quarta", bold: true },
      { text: ".", bold: false },
    ]);
  });

  it("drops heading hashes, list asterisks and stray markers", () => {
    const text = parseChatInline("## Horários\n* Kickboxing\nNota *importante*")
      .map((s) => s.text)
      .join("");
    expect(text).toBe("Horários\n- Kickboxing\nNota importante");
  });

  it("never yields HTML: tags stay literal text", () => {
    const segs = parseChatInline("<img src=x onerror=alert(1)> **ok**");
    expect(segs[0]).toEqual({ text: "<img src=x onerror=alert(1)> ", bold: false });
    expect(segs[1]).toEqual({ text: "ok", bold: true });
  });

  it("plain text passes through unchanged", () => {
    expect(parseChatInline("Olá!")).toEqual([{ text: "Olá!", bold: false }]);
  });
});
