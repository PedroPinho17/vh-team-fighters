export type LlmMessageRole = "system" | "user" | "assistant" | "tool";

export type LlmToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};

export type LlmMessage = {
  role: LlmMessageRole;
  content?: string | null;
  tool_calls?: LlmToolCall[];
  tool_call_id?: string;
  name?: string;
};

export type LlmToolDefinition = {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
};

export type LlmChatRequest = {
  model: string;
  messages: LlmMessage[];
  tools?: LlmToolDefinition[];
  tool_choice?: "auto" | "none";
  temperature?: number;
  /** Only sent for reasoning models (gpt-oss) so short answers are not eaten by thinking. */
  reasoning_effort?: "low" | "medium" | "high";
};

export type LlmChatChoice = {
  message: LlmMessage;
  finish_reason?: string | null;
};

export type LlmChatResponse = {
  choices?: LlmChatChoice[];
  error?: { message?: string; type?: string; code?: string };
};
