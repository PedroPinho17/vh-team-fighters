export type AssistantTable = {
  title: string;
  columns: string[];
  rows: Array<Record<string, string | number | boolean | null>>;
  /** Query that produced the table (text-to-SQL only), shown under «Ver SQL usado». */
  sql?: string;
  /** The query had more rows than the limit (or hit the size cap). */
  truncated?: boolean;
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
  /** Numbers in the answer not found in the SQL results (only when SQL was used). */
  numbersUnverified?: string[];
  /** Document pages the answer cites, with the address of the PDF at that page. */
  sources?: Array<{ documentId: string; title: string; page: number; url: string }>;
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
  "citizenCardNumber",
  "citizen_card_number",
  "cartaoCidadao",
] as const;

export const TOOL_ROW_CAP = 50;
export const ATHLETE_PAYMENT_CAP = 100;

/** Exact reply an editor must get for payment / athlete questions. */
export const EDITOR_FINANCIAL_DENIAL =
  "Não tens permissão para consultar dados financeiros ou de atletas.";
export const MEMBER_MATCH_CAP = 10;
export const ENROLLMENT_CAP = 25;
export const REVENUE_MONTH_CAP = 24;
