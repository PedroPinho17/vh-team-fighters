import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpException, HttpStatus, ServiceUnavailableException } from "@nestjs/common";
import { INCR_WITH_TTL_LUA } from "../common/rate-limit";
import { LlmError } from "../llm/llm.service";
import {
  PUBLIC_CHAT_DAILY_CAP,
  PUBLIC_CHAT_RATE_LIMITED,
  PUBLIC_CHAT_UNAVAILABLE,
  PublicChatService,
} from "./public-chat.service";

describe("PublicChatService", () => {
  const llm = {
    isConfigured: vi.fn(),
    chatCompletion: vi.fn(),
  };
  const redisClient = {
    eval: vi.fn(),
    incr: vi.fn(),
    pexpire: vi.fn(),
  };
  const redis = { client: redisClient };
  const context = {
    getContext: vi.fn().mockResolvedValue({
      club: { clubName: "VH Team Fighters" },
      contact: { address: "Rua Exemplo" },
      pages: [],
      modalities: [{ name: "Muay Thai" }],
      schedule: [],
      plans: [],
      faq: [],
      associationPosts: [],
      sponsors: [],
    }),
  };

  let service: PublicChatService;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.PUBLIC_CHAT_DAILY_LIMIT = "300";
    delete process.env.LLM_MODEL_PUBLIC;
    redisClient.eval.mockResolvedValue(1);
    llm.isConfigured.mockReturnValue(true);
    llm.chatCompletion.mockResolvedValue({
      choices: [{ message: { content: "Temos Muay Thai e Boxe." } }],
    });
    service = new PublicChatService(llm as never, redis as never, context as never);
    service.onModuleInit();
  });

  it("returns reply from LLM with public model override", async () => {
    process.env.LLM_MODEL_PUBLIC = "openai/gpt-oss-20b";
    const result = await service.chat({ message: "Que modalidades existem?" }, "1.2.3.4");
    expect(result.reply).toBe("Temos Muay Thai e Boxe.");
    expect(llm.chatCompletion).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "openai/gpt-oss-20b",
        messages: expect.arrayContaining([
          expect.objectContaining({ role: "system" }),
          expect.objectContaining({ role: "user", content: "Que modalidades existem?" }),
        ]),
        reasoning_effort: "low",
      }),
      { timeoutMs: 15_000 },
    );
    const system = llm.chatCompletion.mock.calls[0][0].messages[0].content as string;
    expect(system).toMatch(/pt-PT|português europeu/i);
    expect(system).toMatch(/Muay Thai/);
  });

  it("asks the model to answer in English when locale is en", async () => {
    await service.chat({ message: "Which classes?", locale: "en" }, "1.2.3.4");
    const system = llm.chatCompletion.mock.calls.at(-1)?.[0].messages[0].content as string;
    expect(system).toMatch(/natural English \(en-GB\)/);
    expect(system).not.toMatch(/Responde SEMPRE em português/);
  });

  it("returns 503 before burning rate/daily counters when LLM is missing", async () => {
    llm.isConfigured.mockReturnValue(false);
    await expect(
      service.chat({ message: "Olá clube" }, "1.2.3.4"),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);

    expect(redisClient.eval).not.toHaveBeenCalled();
    expect(llm.chatCompletion).not.toHaveBeenCalled();

    try {
      await service.chat({ message: "Olá clube" }, "1.2.3.4");
    } catch (error) {
      const ex = error as ServiceUnavailableException;
      expect(ex.getStatus()).toBe(HttpStatus.SERVICE_UNAVAILABLE);
      expect(ex.message).toBe(PUBLIC_CHAT_UNAVAILABLE);
      expect(JSON.stringify(ex.getResponse())).not.toMatch(/LLM_API_KEY|process\.env|GROQ/i);
    }
  });

  it("enforces per-IP rate limit with 429 pt-PT message via atomic eval", async () => {
    redisClient.eval.mockResolvedValue(11);
    await expect(
      service.chat({ message: "Onde fica o ginásio?" }, "9.9.9.9"),
    ).rejects.toMatchObject({
      status: HttpStatus.TOO_MANY_REQUESTS,
      message: PUBLIC_CHAT_RATE_LIMITED,
    });
    expect(redisClient.eval).toHaveBeenCalledWith(
      INCR_WITH_TTL_LUA,
      1,
      "rl:public-chat:9.9.9.9",
      String(10 * 60 * 1000),
    );
    expect(redisClient.incr).not.toHaveBeenCalled();
    expect(llm.chatCompletion).not.toHaveBeenCalled();
  });

  it("enforces global daily cap with 429 pt-PT message via atomic eval", async () => {
    process.env.PUBLIC_CHAT_DAILY_LIMIT = "2";
    service = new PublicChatService(llm as never, redis as never, context as never);
    service.onModuleInit();

    const day = new Date().toISOString().slice(0, 10);
    redisClient.eval
      .mockResolvedValueOnce(1) // IP
      .mockResolvedValueOnce(3); // daily over limit 2

    await expect(
      service.chat({ message: "Como faço uma inscrição?" }, "8.8.8.8"),
    ).rejects.toMatchObject({
      status: HttpStatus.TOO_MANY_REQUESTS,
      message: PUBLIC_CHAT_DAILY_CAP,
    });
    expect(redisClient.eval).toHaveBeenNthCalledWith(
      2,
      INCR_WITH_TTL_LUA,
      1,
      `public-chat:daily:${day}`,
      String(48 * 60 * 60 * 1000),
    );
    expect(llm.chatCompletion).not.toHaveBeenCalled();
  });

  it("maps ServiceUnavailableException from LLM to public 503 message", async () => {
    llm.chatCompletion.mockRejectedValue(
      new ServiceUnavailableException("Assistente de IA não configurado (LLM_API_KEY em falta)."),
    );
    await expect(
      service.chat({ message: "Horários?" }, "1.1.1.1"),
    ).rejects.toMatchObject({
      message: PUBLIC_CHAT_UNAVAILABLE,
    });
  });

  it("includes trimmed history but never calls LLM with client system role in history", async () => {
    await service.chat(
      {
        message: "E o preço?",
        history: [
          { role: "user", content: "Olá" },
          { role: "assistant", content: "Olá! Em que posso ajudar?" },
        ],
      },
      "2.2.2.2",
    );
    const msgs = llm.chatCompletion.mock.calls[0][0].messages as Array<{ role: string }>;
    const clientRoles = msgs.slice(1, -1).map((m) => m.role);
    expect(clientRoles).toEqual(["user", "assistant"]);
    expect(msgs.filter((m) => m.role === "system")).toHaveLength(1);
  });

  it("does not send reasoning_effort to non-gpt-oss models", async () => {
    process.env.LLM_MODEL_PUBLIC = "llama-3.3-70b-versatile";
    await service.chat({ message: "Horários?" }, "1.1.1.2");
    expect(llm.chatCompletion.mock.calls[0][0]).not.toHaveProperty("reasoning_effort");
  });

  it("asks once more when the model returns an empty answer, then succeeds", async () => {
    llm.chatCompletion
      .mockResolvedValueOnce({ choices: [{ message: { content: "   " } }] })
      .mockResolvedValueOnce({ choices: [{ message: { content: "Treinamos à segunda." } }] });
    await expect(service.chat({ message: "Horários?" }, "4.4.4.4")).resolves.toEqual({
      reply: "Treinamos à segunda.",
    });
    expect(llm.chatCompletion).toHaveBeenCalledTimes(2);
  });

  it("returns a typed 502 (not a fake reply) when the answer stays empty", async () => {
    llm.chatCompletion.mockResolvedValue({ choices: [{ message: { content: null } }] });
    const error = await service.chat({ message: "Horários?" }, "5.5.5.5").catch((e) => e);
    expect(error).toBeInstanceOf(LlmError);
    expect(error.getStatus()).toBe(HttpStatus.BAD_GATEWAY);
    expect(error.getResponse()).toMatchObject({ code: "LLM_EMPTY" });
    expect(llm.chatCompletion).toHaveBeenCalledTimes(2);
  });

  it("marks the per-IP and daily 429s with a machine-readable code", async () => {
    redisClient.eval.mockResolvedValue(11);
    const ipError = await service.chat({ message: "Onde fica?" }, "6.6.6.6").catch((e) => e);
    expect(ipError.getResponse()).toMatchObject({
      statusCode: 429,
      message: PUBLIC_CHAT_RATE_LIMITED,
      code: "RATE_LIMITED",
    });

    process.env.PUBLIC_CHAT_DAILY_LIMIT = "1";
    service = new PublicChatService(llm as never, redis as never, context as never);
    service.onModuleInit();
    redisClient.eval.mockReset();
    redisClient.eval.mockResolvedValueOnce(1).mockResolvedValueOnce(2);
    const dailyError = await service.chat({ message: "Onde fica?" }, "6.6.6.7").catch((e) => e);
    expect(dailyError.getResponse()).toMatchObject({ code: "DAILY_CAP" });
  });

  it("passes provider errors through with their typed code", async () => {
    llm.chatCompletion.mockRejectedValue(
      new LlmError("LLM_RATE_LIMITED", "demasiados pedidos", HttpStatus.TOO_MANY_REQUESTS, true),
    );
    const error = await service.chat({ message: "Teste" }, "7.7.7.7").catch((e) => e);
    expect(error.getStatus()).toBe(429);
    expect(error.getResponse()).toMatchObject({ code: "LLM_RATE_LIMITED" });
  });

  it("wraps unexpected non-HTTP failures in a typed 502 without leaking the cause", async () => {
    llm.chatCompletion.mockRejectedValue(new TypeError("boom: secret-detail"));
    const error = await service.chat({ message: "Teste" }, "8.8.4.4").catch((e) => e);
    expect(error).toBeInstanceOf(LlmError);
    expect(JSON.stringify(error.getResponse())).not.toMatch(/secret-detail|boom/);
    expect(error.getResponse()).toMatchObject({ code: "LLM_UPSTREAM" });
  });

  it("keeps long assistant replies in history up to 1200 characters", async () => {
    await service.chat(
      {
        message: "E o preço?",
        history: [
          { role: "user", content: "Contactos?" },
          { role: "assistant", content: "x".repeat(1500) },
        ],
      },
      "2.2.2.3",
    );
    const msgs = llm.chatCompletion.mock.calls[0][0].messages as Array<{ content: string }>;
    expect(msgs[2].content).toHaveLength(1200);
  });

  it("puts the concrete-answer rules in the system prompt", async () => {
    await service.chat({ message: "Quanto custa kickboxing?" }, "9.9.9.8");
    const system = llm.chatCompletion.mock.calls[0][0].messages[0].content as string;
    expect(system).toMatch(/Nomeia sempre a aula ou o plano/);
    expect(system).toMatch(/2 ou mais itens/);
    expect(system).toMatch(/várias perguntas/);
    expect(system).toMatch(/Nunca inventes/);
    expect(system).toMatch(/pagamentos pessoais/);
  });

  it("rethrows non-503 HttpExceptions from LLM", async () => {
    llm.chatCompletion.mockRejectedValue(
      new HttpException("O fornecedor de IA está indisponível de momento. Tenta mais tarde.", HttpStatus.BAD_GATEWAY),
    );
    await expect(service.chat({ message: "Teste" }, "3.3.3.3")).rejects.toMatchObject({
      status: HttpStatus.BAD_GATEWAY,
    });
  });
});
