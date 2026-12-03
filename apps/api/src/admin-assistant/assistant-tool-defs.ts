import type { LlmToolDefinition } from "../llm/llm.types";

export const ASSISTANT_TOOL_NAMES = [
  "getPaymentSummary",
  "listUnpaidMembers",
  "listOverdueMembers",
  "getMemberStatus",
  "countActiveMembers",
  "getRevenueByMonth",
  "listRecentEnrollments",
] as const;

export type AssistantToolName = (typeof ASSISTANT_TOOL_NAMES)[number];

export function isAssistantToolName(name: string): name is AssistantToolName {
  return (ASSISTANT_TOOL_NAMES as readonly string[]).includes(name);
}

const kindEnum = {
  type: "string",
  enum: ["TRAINING", "MEMBERSHIP"],
  description: "TRAINING = mensalidades de atletas; MEMBERSHIP = quotas de sócios.",
};

export const ASSISTANT_TOOLS: LlmToolDefinition[] = [
  {
    type: "function",
    function: {
      name: "getPaymentSummary",
      description:
        "Resumo de cobranças: total previsto, pago, pendente e em atraso (contagens e euros).",
      parameters: {
        type: "object",
        properties: {
          period: {
            type: "string",
            description: "Período YYYY-MM (mensal) ou YYYY (anual). Opcional.",
          },
          kind: kindEnum,
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "listUnpaidMembers",
      description:
        "Lista até 50 cobranças por pagar (PENDING/PARTIAL) com nome, plano, período e valores.",
      parameters: {
        type: "object",
        properties: {
          period: { type: "string", description: "YYYY-MM ou YYYY. Opcional." },
          kind: kindEnum,
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "listOverdueMembers",
      description: "Lista até 50 cobranças em atraso (vencimento UTC já passou e ainda por pagar).",
      parameters: {
        type: "object",
        properties: { kind: kindEnum },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "getMemberStatus",
      description:
        "Procura membros pelo nome (correspondência aproximada). Devolve estado, planos e cobranças recentes (máx. 10 nomes).",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string", description: "Nome ou parte do nome a procurar." },
        },
        required: ["name"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "countActiveMembers",
      description: "Conta atletas ativos, sócios ativos e quem é ambos (status ACTIVE).",
      parameters: {
        type: "object",
        properties: { kind: kindEnum },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "getRevenueByMonth",
      description:
        "Receitas mensais agregadas (pagamentos recebidos) entre from e to (YYYY-MM), máx. 24 meses.",
      parameters: {
        type: "object",
        properties: {
          from: { type: "string", description: "Mês inicial YYYY-MM." },
          to: { type: "string", description: "Mês final YYYY-MM." },
          kind: kindEnum,
        },
        required: ["from", "to"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "listRecentEnrollments",
      description: "Últimas inscrições públicas (máx. 25): nome, interesse, estado, data, convertida.",
      parameters: {
        type: "object",
        properties: {
          limit: { type: "integer", description: "1 a 25. Predefinição 10." },
        },
        additionalProperties: false,
      },
    },
  },
];
