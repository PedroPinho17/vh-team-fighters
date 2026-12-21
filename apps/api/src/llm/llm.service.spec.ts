import { afterEach, describe, expect, it, vi } from "vitest";
import { HttpException, Logger, ServiceUnavailableException } from "@nestjs/common";
import {
  LLM_MSG_PAYLOAD_TOO_LARGE,
  LLM_NOT_CONFIGURED,
  LlmError,
  LlmService,
  parseRetryAfterMs,
  resolveLlmConfig,
} from "./llm.service";

describe("resolveLlmConfig", () => {
  it("applies defaults", () => {
    const cfg = resolveLlmConfig({});
    expect(cfg.baseUrl).toBe("https://api.groq.com/openai/v1");
    expect(cfg.apiKey).toBeNull();
    expect(cfg.model).toBe("openai/gpt-oss-120b");
    expect(cfg.timeoutMs).toBe(20_000);
  });
});

describe("LlmService", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("throws 503 when LLM_API_KEY is missing", async () => {
    const llm = new LlmService(resolveLlmConfig({}));
    expect(llm.isConfigured()).toBe(false);
    expect(() => llm.assertConfigured()).toThrow(ServiceUnavailableException);
    await expect(llm.chatCompletion({ messages: [] })).rejects.toMatchObject({
      message: LLM_NOT_CONFIGURED,
    });
  });

  it("runs a tool-call round then returns the final answer", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          choices: [
            {
              message: {
                role: "assistant",
                content: null,
                tool_calls: [
                  {
                    id: "call_1",
                    type: "function",
                    function: { name: "countActiveMembers", arguments: "{}" },
                  },
                ],
              },
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          choices: [{ message: { role: "assistant", content: "Há 12 atletas ativos." } }],
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const llm = new LlmService({
      baseUrl: "https://example.test/v1",
      apiKey: "test-key",
      model: "test-model",
      timeoutMs: 5000,
    });
    const executeTool = vi.fn().mockResolvedValue({ activeAthletes: 12 });
    const result = await llm.chatWithTools({
      system: "sys",
      user: "quantos atletas?",
      tools: [],
      executeTool,
    });

    expect(result.answer).toBe("Há 12 atletas ativos.");
    expect(result.toolsUsed).toEqual(["countActiveMembers"]);
    expect(executeTool).toHaveBeenCalledWith("countActiveMembers", {});
    const auth = (fetchMock.mock.calls[0][1] as RequestInit).headers as Record<string, string>;
    expect(auth.Authorization).toBe("Bearer test-key");
  });

  it("sends history, model, sampling and timeout options through the tool loop", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ choices: [{ message: { role: "assistant", content: "Segunda." } }] }));
    vi.stubGlobal("fetch", fetchMock);
    const llm = new LlmService({ baseUrl: "https://example.test/v1", apiKey: "k", model: "default", timeoutMs: 5000 });
    const result = await llm.chatWithTools({
      system: "sys",
      user: "e amanhã?",
      history: [
        { role: "user", content: "treinos?" },
        { role: "assistant", content: "Hoje há." },
      ],
      tools: [],
      executeTool: vi.fn(),
      model: "public-model",
      temperature: 0.3,
      reasoningEffort: "low",
      timeoutMs: 1000,
    });
    expect(result.answer).toBe("Segunda.");
    const body = JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body));
    expect(body).toMatchObject({ model: "public-model", temperature: 0.3, reasoning_effort: "low" });
    expect(body.messages.map((m: { role: string }) => m.role)).toEqual(["system", "user", "assistant", "user"]);
  });

  it("maps abort to gateway timeout without leaking secrets", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() => {
        const err = new Error("aborted");
        err.name = "AbortError";
        return Promise.reject(err);
      }),
    );
    const llm = new LlmService({
      baseUrl: "https://example.test/v1",
      apiKey: "secret-should-not-leak",
      model: "m",
      timeoutMs: 1000,
    });
    try {
      await llm.chatCompletion({ messages: [{ role: "user", content: "oi" }] });
      expect.fail("expected throw");
    } catch (error) {
      expect(error).toBeInstanceOf(HttpException);
      expect(String((error as Error).message)).not.toContain("secret-should-not-leak");
      expect((error as HttpException).getStatus()).toBe(504);
    }
  });
});

describe("LlmService retries and typed errors", () => {
  const OK = { choices: [{ message: { role: "assistant", content: "Olá" } }] };
  const config = {
    baseUrl: "https://example.test/v1",
    apiKey: "secret-should-not-leak",
    model: "m",
    timeoutMs: 1000,
    retryBaseMs: 0,
  };
  const req = { messages: [{ role: "user" as const, content: "texto privado do utilizador" }] };

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("does not retry a 429 without Retry-After (a blind retry only burns the free quota)", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: { message: "slow down" } }, 429))
      .mockResolvedValueOnce(jsonResponse(OK));
    vi.stubGlobal("fetch", fetchMock);
    const error = await new LlmService(config).chatCompletion(req).catch((e) => e);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(error).toBeInstanceOf(LlmError);
    expect(error.getStatus()).toBe(429);
    expect(error.getResponse()).toMatchObject({ statusCode: 429, code: "LLM_RATE_LIMITED" });
    expect(error.retryable).toBe(false);
  });

  it("retries a 429 once when Retry-After is short (up to 3 s), and returns the second answer", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, 429, { "retry-after": "0" }))
      .mockResolvedValueOnce(jsonResponse(OK));
    vi.stubGlobal("fetch", fetchMock);
    await expect(new LlmService(config).chatCompletion(req)).resolves.toEqual(OK);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("retries once after a 5xx and after a network error", async () => {
    const fetch5xx = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, 503))
      .mockResolvedValueOnce(jsonResponse(OK));
    vi.stubGlobal("fetch", fetch5xx);
    await expect(new LlmService(config).chatCompletion(req)).resolves.toEqual(OK);
    expect(fetch5xx).toHaveBeenCalledTimes(2);

    const fetchNet = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("fetch failed"))
      .mockResolvedValueOnce(jsonResponse(OK));
    vi.stubGlobal("fetch", fetchNet);
    await expect(new LlmService(config).chatCompletion(req)).resolves.toEqual(OK);
    expect(fetchNet).toHaveBeenCalledTimes(2);
  });

  it("gives up after one retry with a typed 429 (LLM_RATE_LIMITED)", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ error: { type: "tokens" } }, 429, { "retry-after": "0" }));
    vi.stubGlobal("fetch", fetchMock);
    const error = await new LlmService(config).chatCompletion(req).catch((e) => e);
    expect(error).toBeInstanceOf(LlmError);
    expect(error.getStatus()).toBe(429);
    expect(error.getResponse()).toMatchObject({ statusCode: 429, code: "LLM_RATE_LIMITED" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("maps a persistent 5xx / network failure to typed 502 errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({}, 500)));
    const upstream = await new LlmService(config).chatCompletion(req).catch((e) => e);
    expect(upstream.getStatus()).toBe(502);
    expect(upstream.getResponse()).toMatchObject({ code: "LLM_UPSTREAM" });

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    const network = await new LlmService(config).chatCompletion(req).catch((e) => e);
    expect(network.getStatus()).toBe(502);
    expect(network.getResponse()).toMatchObject({ code: "LLM_NETWORK" });
  });

  it("maps a 413 to LLM_PAYLOAD_TOO_LARGE (413) and never retries it", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ error: { message: "Request too large" } }, 413));
    vi.stubGlobal("fetch", fetchMock);
    const error = await new LlmService(config).chatCompletion(req).catch((e) => e);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(error).toBeInstanceOf(LlmError);
    expect(error.getStatus()).toBe(413);
    expect(error.retryable).toBe(false);
    expect(error.getResponse()).toEqual({
      statusCode: 413,
      message: LLM_MSG_PAYLOAD_TOO_LARGE,
      code: "LLM_PAYLOAD_TOO_LARGE",
    });
    // Never the provider's text.
    expect(JSON.stringify(error.getResponse())).not.toContain("Request too large");
  });

  it("exposes the model a call uses when it names none", () => {
    expect(new LlmService(resolveLlmConfig({ LLM_MODEL_ADMIN: "llama-3.3-70b-versatile" })).model).toBe(
      "llama-3.3-70b-versatile",
    );
    expect(new LlmService(resolveLlmConfig({})).model).toBe("openai/gpt-oss-120b");
  });

  it.each([400, 401, 403, 404])("does not retry a %i (our request is wrong)", async (status) => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ error: { message: "nope" } }, status));
    vi.stubGlobal("fetch", fetchMock);
    const error = await new LlmService(config).chatCompletion(req).catch((e) => e);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(error.getStatus()).toBe(502);
    expect(error.getResponse()).toMatchObject({ code: "LLM_UPSTREAM" });
  });

  it("does not retry timeouts, and types them as 504", async () => {
    const abort = new Error("aborted");
    abort.name = "AbortError";
    const fetchMock = vi.fn().mockRejectedValue(abort);
    vi.stubGlobal("fetch", fetchMock);
    const error = await new LlmService(config).chatCompletion(req).catch((e) => e);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(error.getStatus()).toBe(504);
    expect(error.getResponse()).toMatchObject({ code: "LLM_TIMEOUT" });
  });

  it("flags an invalid JSON 200 as LLM_BAD_RESPONSE without retrying", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, text: async () => "<html>" });
    vi.stubGlobal("fetch", fetchMock);
    const error = await new LlmService(config).chatCompletion(req).catch((e) => e);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(error.getResponse()).toMatchObject({ code: "LLM_BAD_RESPONSE" });
  });

  it("treats a non-JSON 502 page as a retryable outage", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 502, text: async () => "<html>bad gateway</html>" })
      .mockResolvedValueOnce(jsonResponse(OK));
    vi.stubGlobal("fetch", fetchMock);
    await expect(new LlmService(config).chatCompletion(req)).resolves.toEqual(OK);
  });

  it("honours a short Retry-After and skips the retry when it is long", async () => {
    vi.useFakeTimers();
    try {
      const fetchShort = vi
        .fn()
        .mockResolvedValueOnce(jsonResponse({}, 429, { "retry-after": "1" }))
        .mockResolvedValueOnce(jsonResponse(OK));
      vi.stubGlobal("fetch", fetchShort);
      const pending = new LlmService(config).chatCompletion(req);
      await vi.advanceTimersByTimeAsync(1000);
      await expect(pending).resolves.toEqual(OK);
      expect(fetchShort).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }

    const fetchLong = vi.fn().mockResolvedValue(jsonResponse({}, 429, { "retry-after": "30" }));
    vi.stubGlobal("fetch", fetchLong);
    const error = await new LlmService(config).chatCompletion(req).catch((e) => e);
    expect(fetchLong).toHaveBeenCalledTimes(1);
    expect(error.getResponse()).toMatchObject({ code: "LLM_RATE_LIMITED" });
  });

  it("supports per-call maxRetries and timeout overrides", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({}, 500));
    vi.stubGlobal("fetch", fetchMock);
    await new LlmService(config).chatCompletion(req, { maxRetries: 0, timeoutMs: 500 }).catch(() => null);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("sends reasoning_effort only when asked", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(OK));
    vi.stubGlobal("fetch", fetchMock);
    await new LlmService(config).chatCompletion({ ...req, reasoning_effort: "low" });
    await new LlmService(config).chatCompletion(req);
    const first = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
    const second = JSON.parse((fetchMock.mock.calls[1][1] as RequestInit).body as string);
    expect(first.reasoning_effort).toBe("low");
    expect(second).not.toHaveProperty("reasoning_effort");
  });

  it("logs the cause without secrets, provider text or user text", async () => {
    const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse({ error: { message: "Invalid key secret-should-not-leak", type: "invalid_request_error" } }, 401),
      ),
    );
    await new LlmService(config).chatCompletion(req).catch(() => null);
    const logged = warn.mock.calls.map((c) => String(c[0])).join("\n");
    expect(logged).toMatch(/status=401/);
    expect(logged).toMatch(/type=invalid_request_error/);
    expect(logged).not.toMatch(/secret-should-not-leak|texto privado|Invalid key/);
  });

  it("falls back to type '-' when the provider tag is not a safe slug", async () => {
    const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ error: { code: "has spaces & <b>" } }, 400)));
    await new LlmService(config).chatCompletion(req).catch(() => null);
    expect(warn.mock.calls.map((c) => String(c[0])).join("\n")).toMatch(/type=-/);
  });

  it("chatWithTools asks again once when the provider returns no message, then raises LLM_EMPTY", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ choices: [] }));
    vi.stubGlobal("fetch", fetchMock);
    const error = await new LlmService(config)
      .chatWithTools({ system: "s", user: "u", tools: [], executeTool: vi.fn() })
      .catch((e) => e);
    expect(error.getResponse()).toMatchObject({ code: "LLM_EMPTY" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("chatWithTools treats a blank answer as empty (no fake «Sem resposta») and recovers on the retry", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ choices: [{ message: { role: "assistant", content: "  " } }] }))
      .mockResolvedValueOnce(jsonResponse({ choices: [{ message: { role: "assistant", content: "Há 3 em atraso." } }] }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await new LlmService(config).chatWithTools({
      system: "s",
      user: "u",
      tools: [],
      executeTool: vi.fn(),
    });
    expect(result.answer).toBe("Há 3 em atraso.");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("chatWithTools keeps a tool-call round independent of the empty-answer retry", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ choices: [{ message: { role: "assistant", content: null } }] }))
      .mockResolvedValueOnce(
        jsonResponse({
          choices: [
            {
              message: {
                role: "assistant",
                content: null,
                tool_calls: [{ id: "c1", type: "function", function: { name: "t", arguments: "{}" } }],
              },
            },
          ],
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ choices: [{ message: { role: "assistant", content: "Feito." } }] }));
    vi.stubGlobal("fetch", fetchMock);
    const executeTool = vi.fn().mockResolvedValue({ ok: true });
    const result = await new LlmService(config).chatWithTools({ system: "s", user: "u", tools: [], executeTool });
    expect(result).toMatchObject({ answer: "Feito.", toolsUsed: ["t"], rounds: 1 });
  });
});

describe("parseRetryAfterMs", () => {
  it("reads seconds and HTTP dates, ignores junk", () => {
    expect(parseRetryAfterMs("2")).toBe(2000);
    expect(parseRetryAfterMs("0.5")).toBe(500);
    expect(parseRetryAfterMs(undefined)).toBeUndefined();
    expect(parseRetryAfterMs("")).toBeUndefined();
    expect(parseRetryAfterMs("soon")).toBeUndefined();
    const now = Date.parse("2026-12-11T10:00:00Z");
    expect(parseRetryAfterMs("Fri, 11 Dec 2026 10:00:03 GMT", now)).toBe(3000);
    expect(parseRetryAfterMs("Fri, 11 Dec 2026 09:00:00 GMT", now)).toBe(0);
  });
});

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
    text: async () => JSON.stringify(body),
  };
}
