import type { PublicModules } from "@/lib/modules";
import { normalizeRole } from "@/lib/roles";
import type { AssistantSource } from "@/lib/assistant-sources";

export type AssistantTable = {
  title: string;
  columns: string[];
  rows: Array<Record<string, string | number | boolean | null>>;
  /** The read-only query behind the table (free questions answered with SQL). */
  sql?: string;
  /** More rows existed than the ones shown. */
  truncated?: boolean;
};

export type AssistantReply = {
  answer: string;
  toolsUsed: string[];
  tables: AssistantTable[];
  generatedAt: string;
  /** Numbers in the answer that do not appear in the data the assistant read. */
  numbersUnverified?: string[];
  /** Document pages the answer cites. */
  sources?: AssistantSource[];
};

export type ChatTurn =
  | { id: string; role: "user"; text: string }
  | {
      id: string;
      role: "assistant";
      text: string;
      toolsUsed: string[];
      tables: AssistantTable[];
      error?: boolean;
      /** Error turn worth a «Tentar outra vez» button (transient failure). */
      retryable?: boolean;
      numbersUnverified?: string[];
      sources?: AssistantSource[];
    };

export const EDITOR_ASSISTANT_SUGGESTIONS = [
  "Quais são os horários de treino?",
  "Que eventos estão publicados?",
  "Quais as últimas notícias?",
  "Quantos atletas há em cada modalidade?",
  "Quais são os patrocinadores ativos?",
];

export function assistantSuggestions(modules: PublicModules, role?: unknown): string[] {
  if (normalizeRole(role) === "EDITOR") return [...EDITOR_ASSISTANT_SUGGESTIONS];
  const chips: string[] = [];
  if (modules.payments) {
    chips.push("Quantos atletas pagaram este mês?");
    chips.push("Quem tem mensalidades em atraso?");
  }
  if (modules.membership) {
    chips.push("Quem tem quotas de sócio em atraso?");
  }
  if (modules.payments || modules.membership) {
    chips.push("Resumo de receitas dos últimos 3 meses");
  }
  if (modules.enrollments) {
    chips.push("Últimas inscrições recebidas");
  }
  return chips;
}

export const ASSISTANT_NOT_CONFIGURED_MSG =
  "IA não configurada. Pede a quem gere o servidor para ligar a chave do assistente.";
/** Our own per-user limit (`RATE_LIMITED`). */
export const ASSISTANT_RATE_LIMITED_MSG =
  "Demasiados pedidos. Espera alguns minutos e tenta novamente.";
/** The AI provider's limit (`LLM_RATE_LIMITED`, e.g. tokens per minute on the free tier). */
export const ASSISTANT_LLM_RATE_LIMITED_MSG =
  "O serviço de IA atingiu o limite de utilização. Espera cerca de um minuto e tenta outra vez.";
/** The prompt was over the provider's size limit (`LLM_PAYLOAD_TOO_LARGE` / 413). */
export const ASSISTANT_PAYLOAD_TOO_LARGE_MSG =
  "A pergunta gerou um pedido demasiado grande. Experimenta escolher menos tabelas ou fazer uma pergunta mais direta.";
export const ASSISTANT_FORBIDDEN_MSG =
  "Não tens permissão para usar o assistente, ou o módulo está desativado.";
export const ASSISTANT_GENERIC_ERROR_MSG =
  "Não consegui obter uma resposta agora. Tenta outra vez daqui a pouco.";

export type AssistantErrorInfo = { text: string; retryable: boolean };

/**
 * Plain pt-PT message for a failed question. Provider wording (502/504) is never shown;
 * validation messages from the API (400/422) are, because they say what to fix.
 * `status` 0 means the request never got an answer (offline, connection dropped). `code` is the
 * API's machine-readable cause (`body.code`), which tells our limit from the provider's.
 */
export function describeAssistantError(status: number, message?: string, code?: string): AssistantErrorInfo {
  if (code === "LLM_PAYLOAD_TOO_LARGE" || status === 413) {
    return { text: ASSISTANT_PAYLOAD_TOO_LARGE_MSG, retryable: false };
  }
  if (code === "LLM_RATE_LIMITED") return { text: ASSISTANT_LLM_RATE_LIMITED_MSG, retryable: true };
  if (status === 503) return { text: ASSISTANT_NOT_CONFIGURED_MSG, retryable: false };
  if (code === "RATE_LIMITED" || status === 429) return { text: ASSISTANT_RATE_LIMITED_MSG, retryable: true };
  if (status === 403) return { text: ASSISTANT_FORBIDDEN_MSG, retryable: false };
  if (status === 400 || status === 422) {
    return { text: message?.trim() || ASSISTANT_GENERIC_ERROR_MSG, retryable: false };
  }
  return { text: ASSISTANT_GENERIC_ERROR_MSG, retryable: true };
}

export function formatAssistantError(status: number, message: string): string {
  return describeAssistantError(status, message).text;
}

/** Shown under an answer whose numbers could not all be found in the data read. */
export function numbersUnverifiedNotice(numbers: readonly string[] | undefined): string | null {
  if (!numbers?.length) return null;
  const list = numbers.slice(0, 5).join(", ");
  return numbers.length === 1
    ? `Confirma na tabela: o número ${list} não aparece nos dados consultados.`
    : `Confirma na tabela: os números ${list} não aparecem nos dados consultados.`;
}

export type AssistantSuggestionIcon = "payments" | "chart" | "members" | "enrollments" | "content";
export type AssistantSuggestionGroup = {
  theme: string;
  items: Array<{ text: string; icon: AssistantSuggestionIcon }>;
};

/** The same suggestions, grouped by theme for the side panel (empty themes left out). */
export function assistantSuggestionGroups(modules: PublicModules, role?: unknown): AssistantSuggestionGroup[] {
  if (normalizeRole(role) === "EDITOR") {
    return [{ theme: "Site", items: EDITOR_ASSISTANT_SUGGESTIONS.map((text) => ({ text, icon: "content" as const })) }];
  }
  const payments: AssistantSuggestionGroup["items"] = [];
  if (modules.payments) {
    payments.push({ text: "Quantos atletas pagaram este mês?", icon: "payments" });
    payments.push({ text: "Quem tem mensalidades em atraso?", icon: "payments" });
  }
  if (modules.payments || modules.membership) {
    payments.push({ text: "Resumo de receitas dos últimos 3 meses", icon: "chart" });
  }
  const groups: AssistantSuggestionGroup[] = [
    { theme: "Pagamentos", items: payments },
    {
      theme: "Sócios",
      items: modules.membership ? [{ text: "Quem tem quotas de sócio em atraso?", icon: "members" }] : [],
    },
    {
      theme: "Inscrições",
      items: modules.enrollments ? [{ text: "Últimas inscrições recebidas", icon: "enrollments" }] : [],
    },
  ];
  return groups.filter((g) => g.items.length > 0);
}
