export type AssistantTable = {
  title: string;
  columns: string[];
  rows: Array<Record<string, string | number | boolean | null>>;
};

export type ToolExecution = {
  /** Payload sent to the LLM (must be PII-free). */
  forLlm: unknown;
  /** Optional structured table for the UI. */
  table?: AssistantTable;
};

export type AssistantQueryResult = {
  answer: string;
  toolsUsed: string[];
  tables: AssistantTable[];
  generatedAt: string;
};

/** Keys that must never appear in LLM tool payloads. */
export const FORBIDDEN_PII_KEYS = [
  "email",
  "phone",
  "nif",
  "guardianName",
  "guardianPhone",
  "guardianEmail",
  "notes",
  "address",
  "morada",
] as const;

export const TOOL_ROW_CAP = 50;
export const MEMBER_MATCH_CAP = 10;
export const ENROLLMENT_CAP = 25;
export const REVENUE_MONTH_CAP = 24;
