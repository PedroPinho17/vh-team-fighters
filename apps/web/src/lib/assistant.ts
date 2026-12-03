import type { PublicModules } from "@/lib/modules";
import { normalizeRole } from "@/lib/roles";

export type AssistantTable = {
  title: string;
  columns: string[];
  rows: Array<Record<string, string | number | boolean | null>>;
};

export type AssistantReply = {
  answer: string;
  toolsUsed: string[];
  tables: AssistantTable[];
  generatedAt: string;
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
    };

export const EDITOR_ASSISTANT_SUGGESTIONS = [
  "Quais são os horários de treino?",
  "Que eventos estão publicados?",
  "Quais as últimas notícias?",
  "Quantos atletas há em cada modalidade?",
  "Quais são os patrocinadores activos?",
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

export function formatAssistantError(status: number, message: string): string {
  if (status === 503) {
    return message || "Assistente de IA não configurado (LLM_API_KEY em falta).";
  }
  if (status === 429) {
    return message || "Demasiados pedidos. Espera alguns minutos e tenta novamente.";
  }
  if (status === 403) {
    return message || "Não tens permissão para usar o assistente, ou o módulo está desativado.";
  }
  return message || "Não foi possível obter uma resposta do assistente.";
}
