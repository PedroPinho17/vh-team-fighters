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

export type AssistantModuleFlags = {
  payments: boolean;
  membership: boolean;
  enrollments: boolean;
};

function kindProperty(kinds: Array<"TRAINING" | "MEMBERSHIP">) {
  return {
    type: "string",
    enum: kinds,
    description:
      "TRAINING = mensalidades de atletas; MEMBERSHIP = quotas de sócios. Só valores de módulos activos.",
  };
}

/** Tool schemas exposed to the LLM, filtered by currently enabled modules. */
export function buildAssistantTools(flags: AssistantModuleFlags): LlmToolDefinition[] {
  const kinds: Array<"TRAINING" | "MEMBERSHIP"> = [];
  if (flags.payments) kinds.push("TRAINING");
  if (flags.membership) kinds.push("MEMBERSHIP");

  const tools: LlmToolDefinition[] = [];

  if (kinds.length > 0) {
    const kind = kindProperty(kinds);
    tools.push(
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
              kind,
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
              kind,
            },
            additionalProperties: false,
          },
        },
      },
      {
        type: "function",
        function: {
          name: "listOverdueMembers",
          description:
            "Lista até 50 cobranças em atraso (vencimento UTC já passou e ainda por pagar).",
          parameters: {
            type: "object",
            properties: { kind },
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
          description: "Conta atletas ativos e/ou sócios ativos (status ACTIVE) conforme módulos activos.",
          parameters: {
            type: "object",
            properties: { kind },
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
              kind,
            },
            required: ["from", "to"],
            additionalProperties: false,
          },
        },
      },
    );
  }

  if (flags.enrollments) {
    tools.push({
      type: "function",
      function: {
        name: "listRecentEnrollments",
        description:
          "Últimas inscrições públicas (máx. 25): nome, estado, data, se já foi convertida em atleta.",
        parameters: {
          type: "object",
          properties: {
            limit: { type: "integer", description: "1 a 25. Predefinição 10." },
          },
          additionalProperties: false,
        },
      },
    });
  }

  return tools;
}

/** @deprecated Prefer {@link buildAssistantTools} with live module flags. */
export const ASSISTANT_TOOLS = buildAssistantTools({
  payments: true,
  membership: true,
  enrollments: true,
});
