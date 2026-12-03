import { afterEach, describe, expect, it, vi } from "vitest";
import { HttpException, ServiceUnavailableException } from "@nestjs/common";
import { LLM_NOT_CONFIGURED, LlmService, resolveLlmConfig } from "./llm.service";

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

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  };
}
