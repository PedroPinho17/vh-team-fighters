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
};

export type LlmChatChoice = {
  message: LlmMessage;
  finish_reason?: string | null;
};

export type LlmChatResponse = {
  choices?: LlmChatChoice[];
  error?: { message?: string };
};
