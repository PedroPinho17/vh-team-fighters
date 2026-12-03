import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import type {
  LlmChatRequest,
  LlmChatResponse,
  LlmMessage,
  LlmToolCall,
  LlmToolDefinition,
} from "./llm.types";

export const LLM_NOT_CONFIGURED =
  "Assistente de IA não configurado (LLM_API_KEY em falta).";

const MAX_TOOL_ROUNDS = 3;

export type LlmConfig = {
  baseUrl: string;
  apiKey: string | null;
  model: string;
  timeoutMs: number;
};

export function resolveLlmConfig(env: NodeJS.ProcessEnv = process.env): LlmConfig {
  const timeoutRaw = Number(env.LLM_TIMEOUT_MS ?? "20000");
  return {
    baseUrl: (env.LLM_BASE_URL?.trim() || "https://api.groq.com/openai/v1").replace(/\/$/, ""),
    apiKey: env.LLM_API_KEY?.trim() || null,
    model: env.LLM_MODEL_ADMIN?.trim() || "openai/gpt-oss-120b",
    timeoutMs:
      Number.isFinite(timeoutRaw) && timeoutRaw >= 1000 && timeoutRaw <= 120_000
        ? timeoutRaw
        : 20_000,
  };
}

export type ToolExecutor = (
  name: string,
  args: Record<string, unknown>,
) => Promise<unknown>;

export type ChatWithToolsResult = {
  answer: string;
  toolsUsed: string[];
  rounds: number;
};

@Injectable()
export class LlmService {
  private readonly logger = new Logger(LlmService.name);

  constructor(private readonly config: LlmConfig = resolveLlmConfig()) {}

  isConfigured(): boolean {
    return Boolean(this.config.apiKey);
  }

  assertConfigured(): void {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(LLM_NOT_CONFIGURED);
    }
  }

  /** Low-level chat completion with timeout. Never returns API keys in errors. */
  async chatCompletion(body: Omit<LlmChatRequest, "model"> & { model?: string }): Promise<LlmChatResponse> {
    this.assertConfigured();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);
    try {
      const res = await fetch(`${this.config.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.config.apiKey}`,
        },
        body: JSON.stringify({
          model: body.model ?? this.config.model,
          messages: body.messages,
          tools: body.tools,
          tool_choice: body.tool_choice,
          temperature: body.temperature ?? 0.2,
        } satisfies LlmChatRequest),
        signal: controller.signal,
      });
      const text = await res.text();
      let json: LlmChatResponse = {};
      try {
        json = text ? (JSON.parse(text) as LlmChatResponse) : {};
      } catch {
        throw new HttpException(
          "O fornecedor de IA devolveu uma resposta inválida.",
          HttpStatus.BAD_GATEWAY,
        );
      }
      if (!res.ok) {
        this.logger.warn(`LLM upstream ${res.status}`);
        throw new HttpException(
          "O fornecedor de IA está indisponível de momento. Tenta mais tarde.",
          res.status >= 500 ? HttpStatus.BAD_GATEWAY : HttpStatus.BAD_REQUEST,
        );
      }
      return json;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      if (error instanceof Error && error.name === "AbortError") {
        throw new HttpException(
          "O pedido ao assistente demorou demasiado tempo.",
          HttpStatus.GATEWAY_TIMEOUT,
        );
      }
      this.logger.warn(`LLM request failed: ${error instanceof Error ? error.message : "unknown"}`);
      throw new HttpException(
        "Não foi possível contactar o assistente de IA.",
        HttpStatus.BAD_GATEWAY,
      );
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Runs up to {@link MAX_TOOL_ROUNDS} tool rounds, then returns the final assistant text.
   * `executeTool` must return a JSON-serializable, PII-free payload for the model.
   */
  async chatWithTools(opts: {
    system: string;
    user: string;
    tools: LlmToolDefinition[];
    executeTool: ToolExecutor;
  }): Promise<ChatWithToolsResult> {
    const messages: LlmMessage[] = [
      { role: "system", content: opts.system },
      { role: "user", content: opts.user },
    ];
    const toolsUsed: string[] = [];
    let rounds = 0;

    while (rounds < MAX_TOOL_ROUNDS) {
      const response = await this.chatCompletion({
        messages,
        tools: opts.tools,
        tool_choice: "auto",
      });
      const message = response.choices?.[0]?.message;
      if (!message) {
        throw new HttpException(
          "O assistente não devolveu uma resposta útil.",
          HttpStatus.BAD_GATEWAY,
        );
      }

      const toolCalls = message.tool_calls ?? [];
      if (!toolCalls.length) {
        return {
          answer: (message.content ?? "").trim() || "Sem resposta do assistente.",
          toolsUsed: [...new Set(toolsUsed)],
          rounds,
        };
      }

      rounds += 1;
      messages.push({
        role: "assistant",
        content: message.content ?? null,
        tool_calls: toolCalls,
      });

      for (const call of toolCalls) {
        const name = call.function?.name ?? "unknown";
        toolsUsed.push(name);
        const args = parseToolArgs(call);
        let result: unknown;
        try {
          result = await opts.executeTool(name, args);
        } catch (error) {
          result = {
            error: error instanceof Error ? error.message : "Erro ao executar a ferramenta.",
          };
        }
        messages.push({
          role: "tool",
          tool_call_id: call.id,
          name,
          content: JSON.stringify(result),
        });
      }
    }

    // Cap reached: one last completion without tools so the model must answer.
    const final = await this.chatCompletion({
      messages,
      tool_choice: "none",
    });
    const answer = (final.choices?.[0]?.message?.content ?? "").trim();
    return {
      answer: answer || "Atingi o limite de consultas. Reformula a pergunta de forma mais específica.",
      toolsUsed: [...new Set(toolsUsed)],
      rounds,
    };
  }
}

function parseToolArgs(call: LlmToolCall): Record<string, unknown> {
  const raw = call.function?.arguments?.trim() || "{}";
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return {};
  } catch {
    return {};
  }
}

export { MAX_TOOL_ROUNDS };
