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

export const LLM_MSG_RATE_LIMITED =
  "O fornecedor de IA está com demasiados pedidos. Tenta daqui a pouco.";
export const LLM_MSG_UPSTREAM =
  "O fornecedor de IA está indisponível de momento. Tenta mais tarde.";
export const LLM_MSG_TIMEOUT = "O pedido ao assistente demorou demasiado tempo.";
export const LLM_MSG_NETWORK = "Não foi possível contactar o assistente de IA.";
export const LLM_MSG_BAD_RESPONSE = "O fornecedor de IA devolveu uma resposta inválida.";
export const LLM_MSG_EMPTY = "O assistente não devolveu uma resposta útil.";
export const LLM_MSG_PAYLOAD_TOO_LARGE =
  "A pergunta gerou um pedido demasiado grande para o serviço de IA.";

const MAX_TOOL_ROUNDS = 3;
/** One retry (so at most two attempts) for 5xx / network errors, and a 429 with a short Retry-After. */
const DEFAULT_MAX_RETRIES = 1;
const DEFAULT_RETRY_BASE_MS = 500;
/** A provider asking us to wait longer than this is not worth holding the request for. */
const MAX_RETRY_AFTER_MS = 3000;

/** Stable machine-readable cause, sent to the client as `code` and used for logs. */
export type LlmErrorCode =
  | "LLM_RATE_LIMITED"
  | "LLM_TIMEOUT"
  | "LLM_UPSTREAM"
  | "LLM_NETWORK"
  | "LLM_BAD_RESPONSE"
  | "LLM_EMPTY"
  | "LLM_PAYLOAD_TOO_LARGE";

/**
 * Typed provider failure. The body carries `{ statusCode, message, code }` and never the
 * provider payload, API key or user text.
 */
export class LlmError extends HttpException {
  constructor(
    readonly code: LlmErrorCode,
    message: string,
    status: HttpStatus,
    readonly retryable = false,
    readonly retryAfterMs?: number,
  ) {
    super({ statusCode: status, message, code }, status);
  }
}

export type LlmConfig = {
  baseUrl: string;
  apiKey: string | null;
  model: string;
  timeoutMs: number;
  /** Extra attempts after the first for retryable errors (default 1). */
  maxRetries?: number;
  /** Base of the exponential backoff in ms (default 500; 0 disables the wait). */
  retryBaseMs?: number;
};

export type LlmCallOptions = {
  timeoutMs?: number;
  maxRetries?: number;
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

/** `Retry-After` in seconds (or an HTTP date) → ms, or undefined when absent/invalid. */
export function parseRetryAfterMs(header: string | null | undefined, now = Date.now()): number | undefined {
  const raw = header?.trim();
  if (!raw) return undefined;
  const seconds = Number(raw);
  if (Number.isFinite(seconds)) return Math.max(0, Math.round(seconds * 1000));
  const date = Date.parse(raw);
  return Number.isFinite(date) ? Math.max(0, date - now) : undefined;
}

/** Provider error type/code is safe to log (short slug); its free text is not. */
function safeProviderTag(json: LlmChatResponse): string {
  const tag = json.error?.code ?? json.error?.type;
  return typeof tag === "string" && /^[A-Za-z0-9_.-]{1,60}$/.test(tag) ? tag : "-";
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

  /** Model used when a call names none (`LLM_MODEL_ADMIN`, else the default). */
  get model(): string {
    return this.config.model;
  }

  isConfigured(): boolean {
    return Boolean(this.config.apiKey);
  }

  assertConfigured(): void {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(LLM_NOT_CONFIGURED);
    }
  }

  /**
   * Chat completion with a timeout and one retry (exponential backoff) for 5xx / network
   * failures, and for a 429 only when the provider sends a short `Retry-After`. Never puts API keys, provider
   * payloads or user text in errors or logs.
   */
  async chatCompletion(
    body: Omit<LlmChatRequest, "model"> & { model?: string },
    options: LlmCallOptions = {},
  ): Promise<LlmChatResponse> {
    this.assertConfigured();
    const maxRetries = Math.max(0, options.maxRetries ?? this.config.maxRetries ?? DEFAULT_MAX_RETRIES);
    const timeoutMs = options.timeoutMs ?? this.config.timeoutMs;
    const model = body.model ?? this.config.model;

    for (let attempt = 0; ; attempt += 1) {
      try {
        return await this.attemptCompletion(body, model, timeoutMs);
      } catch (error) {
        if (!(error instanceof LlmError)) throw error;
        const canRetry =
          error.retryable &&
          attempt < maxRetries &&
          (error.retryAfterMs === undefined || error.retryAfterMs <= MAX_RETRY_AFTER_MS);
        this.logger.warn(
          `LLM ${error.code} status=${error.getStatus()} model=${model} attempt=${attempt + 1}/${maxRetries + 1} ${canRetry ? "retrying" : "giving up"}`,
        );
        if (!canRetry) throw error;
        await this.wait(this.backoffMs(attempt, error.retryAfterMs));
      }
    }
  }

  private backoffMs(attempt: number, retryAfterMs?: number): number {
    if (retryAfterMs !== undefined) return Math.min(retryAfterMs, MAX_RETRY_AFTER_MS);
    const base = this.config.retryBaseMs ?? DEFAULT_RETRY_BASE_MS;
    return base * 2 ** attempt + Math.random() * (base / 2);
  }

  private wait(ms: number): Promise<void> {
    if (ms <= 0) return Promise.resolve();
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private async attemptCompletion(
    body: Omit<LlmChatRequest, "model"> & { model?: string },
    model: string,
    timeoutMs: number,
  ): Promise<LlmChatResponse> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${this.config.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.config.apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: body.messages,
          tools: body.tools,
          tool_choice: body.tool_choice,
          temperature: body.temperature ?? 0.2,
          reasoning_effort: body.reasoning_effort,
        } satisfies LlmChatRequest),
        signal: controller.signal,
      });
      const text = await res.text();
      let json: LlmChatResponse = {};
      try {
        json = text ? (JSON.parse(text) as LlmChatResponse) : {};
      } catch {
        // A non-JSON 5xx/429 page is still a provider outage, not a malformed success.
        if (!res.ok) json = {};
        else throw new LlmError("LLM_BAD_RESPONSE", LLM_MSG_BAD_RESPONSE, HttpStatus.BAD_GATEWAY);
      }
      if (!res.ok) {
        const tag = safeProviderTag(json);
        this.logger.warn(`LLM upstream status=${res.status} type=${tag}`);
        if (res.status === 429) {
          // Each attempt spends the free tier's requests and tokens: retry only when the
          // provider says when, and soon. Without Retry-After the limit is likely per minute
          // or per day, and a blind retry would only burn more of it.
          const retryAfterMs = parseRetryAfterMs(res.headers?.get?.("retry-after"));
          throw new LlmError(
            "LLM_RATE_LIMITED",
            LLM_MSG_RATE_LIMITED,
            HttpStatus.TOO_MANY_REQUESTS,
            retryAfterMs !== undefined && retryAfterMs <= MAX_RETRY_AFTER_MS,
            retryAfterMs,
          );
        }
        if (res.status === 413) {
          // The prompt (tools + rows) is over the model's limit: the same request fails again.
          throw new LlmError("LLM_PAYLOAD_TOO_LARGE", LLM_MSG_PAYLOAD_TOO_LARGE, HttpStatus.PAYLOAD_TOO_LARGE);
        }
        // 5xx: transient. Other 4xx (bad key, bad model, too large) are our problem: no retry.
        throw new LlmError("LLM_UPSTREAM", LLM_MSG_UPSTREAM, HttpStatus.BAD_GATEWAY, res.status >= 500);
      }
      return json;
    } catch (error) {
      if (error instanceof LlmError) throw error;
      if (error instanceof Error && error.name === "AbortError") {
        throw new LlmError("LLM_TIMEOUT", LLM_MSG_TIMEOUT, HttpStatus.GATEWAY_TIMEOUT);
      }
      throw new LlmError("LLM_NETWORK", LLM_MSG_NETWORK, HttpStatus.BAD_GATEWAY, true);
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
    /** Earlier turns of the conversation (between the system prompt and the new question). */
    history?: Array<{ role: "user" | "assistant"; content: string }>;
    /** Model, sampling and per-attempt timeout (the public chat uses its own). */
    model?: string;
    temperature?: number;
    reasoningEffort?: LlmChatRequest["reasoning_effort"];
    timeoutMs?: number;
  }): Promise<ChatWithToolsResult> {
    const messages: LlmMessage[] = [
      { role: "system", content: opts.system },
      ...(opts.history ?? []).map((turn) => ({ role: turn.role, content: turn.content })),
      { role: "user", content: opts.user },
    ];
    const request = {
      ...(opts.model ? { model: opts.model } : {}),
      ...(opts.temperature !== undefined ? { temperature: opts.temperature } : {}),
      ...(opts.reasoningEffort ? { reasoning_effort: opts.reasoningEffort } : {}),
    };
    const callOptions = opts.timeoutMs ? { timeoutMs: opts.timeoutMs } : undefined;
    const toolsUsed: string[] = [];
    let rounds = 0;
    // A completion with no text and no tool call is asked again once, then fails clearly.
    let emptyRetries = 0;

    while (rounds < MAX_TOOL_ROUNDS) {
      const response = await this.chatCompletion(
        { ...request, messages, tools: opts.tools, tool_choice: "auto" },
        callOptions,
      );
      const message = response.choices?.[0]?.message;
      const toolCalls = message?.tool_calls ?? [];
      if (!toolCalls.length) {
        const answer = (message?.content ?? "").trim();
        if (answer) {
          return { answer, toolsUsed: [...new Set(toolsUsed)], rounds };
        }
        this.logger.warn(`LLM empty completion attempt=${emptyRetries + 1}/2`);
        if (emptyRetries >= 1) {
          throw new LlmError("LLM_EMPTY", LLM_MSG_EMPTY, HttpStatus.BAD_GATEWAY);
        }
        emptyRetries += 1;
        continue;
      }

      rounds += 1;
      messages.push({
        role: "assistant",
        content: message?.content ?? null,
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
    const final = await this.chatCompletion({ ...request, messages, tool_choice: "none" }, callOptions);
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