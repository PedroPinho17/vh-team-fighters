import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  PUBLIC_CHAT_DAILY_MSG,
  PUBLIC_CHAT_GENERIC_ERROR_MSG,
  PUBLIC_CHAT_HISTORY_CHARS,
  PUBLIC_CHAT_QUICK_QUESTIONS,
  PUBLIC_CHAT_RATE_LIMIT_MSG,
  PUBLIC_CHAT_UNAVAILABLE_MSG,
  classifyPublicChatError,
  messageForPublicChatStatus,
  parseChatBlocks,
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
      kind: "busy",
      retryable: true,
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
      kind: "unavailable",
      retryable: false,
    });
    expect(JSON.stringify(result)).not.toMatch(/LLM_API_KEY/);
  });
});

describe("public chat error mapping", () => {
  it("classifies statuses and codes", () => {
    expect(classifyPublicChatError(503)).toBe("unavailable");
    expect(classifyPublicChatError(429)).toBe("busy");
    expect(classifyPublicChatError(429, "LLM_RATE_LIMITED")).toBe("busy");
    expect(classifyPublicChatError(429, "DAILY_CAP")).toBe("daily");
    expect(classifyPublicChatError(400)).toBe("invalid");
    expect(classifyPublicChatError(422)).toBe("invalid");
    expect(classifyPublicChatError(502, "LLM_UPSTREAM")).toBe("generic");
    expect(classifyPublicChatError(504, "LLM_TIMEOUT")).toBe("generic");
  });

  it("shows friendly pt-PT copy and never provider wording", () => {
    expect(messageForPublicChatStatus(502, "O fornecedor de IA está indisponível de momento.")).toBe(
      PUBLIC_CHAT_GENERIC_ERROR_MSG,
    );
    expect(PUBLIC_CHAT_GENERIC_ERROR_MSG).toBe("Não consegui responder agora. Tenta outra vez daqui a pouco.");
    expect(messageForPublicChatStatus(429, "x", "DAILY_CAP")).toBe(PUBLIC_CHAT_DAILY_MSG);
    expect(messageForPublicChatStatus(400, "A mensagem deve ter pelo menos 2 caracteres.")).toBe(
      "A mensagem deve ter pelo menos 2 caracteres.",
    );
    expect(messageForPublicChatStatus(400)).toBe(PUBLIC_CHAT_GENERIC_ERROR_MSG);
  });

  it("marks 502 / 504 / network failures and empty replies as retryable", async () => {
    const upstream = vi.fn().mockResolvedValue({
      ok: false,
      status: 502,
      json: async () => ({ code: "LLM_UPSTREAM", message: "O fornecedor de IA está indisponível" }),
    });
    await expect(postPublicChat({ message: "teste", history: [], fetchImpl: upstream })).resolves.toEqual({
      ok: false,
      status: 502,
      message: PUBLIC_CHAT_GENERIC_ERROR_MSG,
      kind: "generic",
      retryable: true,
    });

    const offline = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(postPublicChat({ message: "teste", history: [], fetchImpl: offline })).resolves.toMatchObject({
      ok: false,
      status: 0,
      kind: "generic",
      retryable: true,
    });

    const empty = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ reply: "  " }) });
    await expect(postPublicChat({ message: "teste", history: [], fetchImpl: empty })).resolves.toMatchObject({
      ok: false,
      kind: "generic",
      retryable: true,
    });
  });

  it("does not offer a retry for the daily cap or validation errors, and copes with a non-JSON body", async () => {
    const daily = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({ code: "DAILY_CAP", message: "limite" }),
    });
    await expect(postPublicChat({ message: "teste", history: [], fetchImpl: daily })).resolves.toMatchObject({
      kind: "daily",
      retryable: false,
    });
    const invalid = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({ message: ["A mensagem deve ter pelo menos 2 caracteres.", "Outra."] }),
    });
    await expect(postPublicChat({ message: "t", history: [], fetchImpl: invalid })).resolves.toMatchObject({
      kind: "invalid",
      retryable: false,
      message: "A mensagem deve ter pelo menos 2 caracteres. Outra.",
    });
    const html = vi.fn().mockResolvedValue({
      ok: false,
      status: 502,
      json: async () => {
        throw new SyntaxError("Unexpected token <");
      },
    });
    await expect(postPublicChat({ message: "teste", history: [], fetchImpl: html })).resolves.toMatchObject({
      kind: "generic",
      retryable: true,
    });
  });

  it("caps each history turn at the server limit so long answers never cause a 400", async () => {
    const long = "a".repeat(PUBLIC_CHAT_HISTORY_CHARS + 300);
    expect(trimChatHistory([{ role: "assistant", content: long }])[0].content).toHaveLength(
      PUBLIC_CHAT_HISTORY_CHARS,
    );
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ reply: "ok" }) });
    await postPublicChat({
      message: "e agora?",
      history: [{ role: "assistant", content: long }],
      locale: "en",
      fetchImpl: fetchMock,
    });
    const sent = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
    expect(sent.history[0].content).toHaveLength(PUBLIC_CHAT_HISTORY_CHARS);
    expect(sent.locale).toBe("en");
  });

  it("passes on only safe document sources and sends history without them", async () => {
    const good = { documentId: "d1", title: "Regulamento", page: 2, url: "/api/public/assistant-documents/d1/file#page=2" };
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ reply: "Ver regulamento.", sources: [good, { ...good, url: "https://mau.pt/x" }] }),
    });
    const result = await postPublicChat({
      message: "e as regras?",
      history: [{ role: "assistant", content: "Olá", sources: [good] }],
      fetchImpl: fetchMock,
    });
    expect(result).toEqual({ ok: true, reply: "Ver regulamento.", sources: [good] });
    const sent = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
    expect(sent.history).toEqual([{ role: "assistant", content: "Olá" }]);
  });
});

describe("parseChatBlocks", () => {
  const text = (segs: Array<{ text: string }>) => segs.map((s) => s.text).join("");

  it("strips a lone leading bullet on a single-line answer", () => {
    const blocks = parseChatBlocks("- Na quarta-feira, o Muay Thai começa às 18:30.");
    expect(blocks).toHaveLength(1);
    expect(blocks[0].type).toBe("paragraph");
    expect(blocks[0].type === "paragraph" && text(blocks[0].lines[0])).toBe(
      "Na quarta-feira, o Muay Thai começa às 18:30.",
    );
  });

  it("renders two or more bullets as a list, with - and * markers", () => {
    const blocks = parseChatBlocks("Temos:\n- Boxe\n* Kickboxing\n• MMA");
    expect(blocks.map((b) => b.type)).toEqual(["paragraph", "list"]);
    const list = blocks[1];
    expect(list.type === "list" && list.ordered).toBe(false);
    expect(list.type === "list" && list.items.map(text)).toEqual(["Boxe", "Kickboxing", "MMA"]);
  });

  it("shows a single bullet inside a longer answer as a sentence", () => {
    const blocks = parseChatBlocks("Resposta curta.\n\n- Só um ponto");
    expect(blocks.map((b) => b.type)).toEqual(["paragraph", "paragraph"]);
  });

  it("supports numbered lists, bold and soft line breaks inside a paragraph", () => {
    const blocks = parseChatBlocks("1. Primeiro\n2. **Segundo**\n\nLinha um\nLinha dois");
    expect(blocks[0].type === "list" && blocks[0].ordered).toBe(true);
    const items = blocks[0].type === "list" ? blocks[0].items : [];
    expect(items[1]).toEqual([{ text: "Segundo", bold: true }]);
    expect(blocks[1].type === "paragraph" && blocks[1].lines).toHaveLength(2);
  });

  it("splits paragraphs on blank lines and separates answers to several questions", () => {
    const blocks = parseChatBlocks("Torna-te sócio pelo formulário.\n\n\n\nNão tenho acesso a pagamentos.");
    expect(blocks).toHaveLength(2);
  });

  it("drops heading hashes, handles CRLF and keeps tags as literal text", () => {
    const blocks = parseChatBlocks("## Horários\r\n<script>alert(1)</script>");
    expect(blocks).toHaveLength(1);
    const lines = blocks[0].type === "paragraph" ? blocks[0].lines.map(text) : [];
    expect(lines).toEqual(["Horários", "<script>alert(1)</script>"]);
  });

  it("returns nothing for blank text and keeps lists apart when the marker type changes", () => {
    expect(parseChatBlocks("  \n \n")).toEqual([]);
    const blocks = parseChatBlocks("- a\n- b\n1. x\n2. y");
    expect(blocks.map((b) => b.type === "list" && b.ordered)).toEqual([false, true]);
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
    expect(widget).toContain("texts.title");
    expect(siteLayout).toContain("copy={publicChatCopy(copy)}");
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
