import { isAdminOrAbove } from "../auth/role-hierarchy";
import { REGISTRATION_FILTERS } from "../registrations/registration-status";
import type { LlmToolDefinition } from "../llm/llm.types";

export const FINANCIAL_TOOL_NAMES = [
  "getPaymentSummary",
  "listUnpaidMembers",
  "listOverdueMembers",
  "getMemberStatus",
  "countActiveMembers",
  "getRevenueByMonth",
  "listRecentEnrollments",
  "listAthletesByPaymentStatus",
  "listSponsorsSummary",
  "listModalityPrices",
  "getRegistrationSummary",
  "listAthletesByRegistrationStatus",
  "listRecentNotifications",
  "listEmailTemplates",
] as const;

/** Content tools an EDITOR may call. No money, no member names, no contracts. */
export const EDITOR_TOOL_NAMES = [
  "listModalitiesWithAthleteCounts",
  "getClubContentOverview",
  "listTrainingSchedule",
  "listPublicSponsors",
] as const;

export const ASSISTANT_TOOL_NAMES = [
  ...FINANCIAL_TOOL_NAMES,
  ...EDITOR_TOOL_NAMES,
] as const;

export type AssistantRoleScope = "admin" | "editor" | "none";

export function assistantRoleScope(role: string | undefined | null): AssistantRoleScope {
  if (isAdminOrAbove(role)) return "admin";
  if (role === "EDITOR") return "editor";
  return "none";
}

export function isToolAllowedForRole(role: string | undefined | null, name: string): boolean {
  const scope = assistantRoleScope(role);
  if (scope === "none") return false;
  if (scope === "editor") return (EDITOR_TOOL_NAMES as readonly string[]).includes(name);
  return (ASSISTANT_TOOL_NAMES as readonly string[]).includes(name);
}

export type AssistantToolName = (typeof ASSISTANT_TOOL_NAMES)[number];

export function isAssistantToolName(name: string): name is AssistantToolName {
  return (ASSISTANT_TOOL_NAMES as readonly string[]).includes(name);
}

export type AssistantModuleFlags = {
  payments: boolean;
  membership: boolean;
  enrollments: boolean;
  /** `sponsors` ModuleFlag. Off: no sponsor tool is offered or executed. */
  sponsors: boolean;
};

/** Tools that only exist while the `sponsors` module is on. */
export const SPONSOR_TOOL_NAMES = ["listSponsorsSummary", "listPublicSponsors"] as const;

export function isToolEnabledByModules(name: string, flags: AssistantModuleFlags): boolean {
  if ((SPONSOR_TOOL_NAMES as readonly string[]).includes(name)) return flags.sponsors;
  return true;
}

function kindProperty(kinds: Array<"TRAINING" | "MEMBERSHIP">) {
  return {
    type: "string",
    enum: kinds,
    description:
      "TRAINING = mensalidades de atletas; MEMBERSHIP = quotas de sócios. Só valores de módulos ativos.",
  };
}

/** Tool schemas exposed to the LLM, filtered by role and enabled modules. */
export function buildAssistantTools(
  flags: AssistantModuleFlags,
  role: string | undefined | null = "ADMIN",
): LlmToolDefinition[] {
  const scope = assistantRoleScope(role);
  if (scope === "none") return [];
  if (scope === "editor") return editorTools(flags);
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
            "Lista até 50 cobranças por pagar (PENDING/PARTIAL) com nome, tipo (inscrição, mensalidade ou quota), período e valores.",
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
            "Procura membros pelo nome (correspondência aproximada). Devolve estado, modalidades, estado da inscrição, plano de quota e cobranças recentes (máx. 10 nomes).",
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
          description: "Conta atletas ativos e/ou sócios ativos (status ACTIVE) conforme módulos ativos.",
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

  if (kinds.length > 0) {
    tools.push({
      type: "function",
      function: {
        name: "listAthletesByPaymentStatus",
        description:
          "Atletas ou sócios pagantes vs em falta num período YYYY-MM. Máximo 100 linhas, sem dados pessoais (sem email, telefone, NIF, morada ou cartão de cidadão).",
        parameters: {
          type: "object",
          properties: {
            period: { type: "string", description: "YYYY-MM. Opcional: mês atual em Lisboa." },
            paymentStatus: {
              type: "string",
              enum: ["all", "paid", "unpaid"],
              description: "all, paid (pagaram) ou unpaid (em falta / parcial).",
            },
          },
          additionalProperties: false,
        },
      },
    });
  }

  if (kinds.length > 0) {
    // Read-only history. The assistant never sends notifications.
    tools.push({
      type: "function",
      function: {
        name: "listRecentNotifications",
        description:
          "Últimas notificações enviadas (email, WhatsApp, grupo): data, canal, público, modelo e totais. Só consulta: o assistente nunca envia mensagens.",
        parameters: {
          type: "object",
          properties: {
            limit: { type: "integer", minimum: 1, maximum: 20, description: "Quantas (1–20, por omissão 10)." },
          },
          additionalProperties: false,
        },
      },
    });
  }

  tools.push({
    type: "function",
    function: {
      name: "listModalityPrices",
      description:
        "Preços: cada modalidade com o grupo de preço, a mensalidade, o valor como modalidade adicional e a taxa de inscrição. Explica como se calcula a mensalidade de um atleta.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
  });

  if (flags.payments) {
    tools.push(
      {
        type: "function",
        function: {
          name: "getRegistrationSummary",
          description:
            "Inscrições dos atletas por estado: pagas, por pagar (com o total em falta), anteriores à app, isentas e sem registo. Usa para «quantos atletas têm a inscrição por pagar?».",
          parameters: { type: "object", properties: {}, additionalProperties: false },
        },
      },
      {
        type: "function",
        function: {
          name: "listAthletesByRegistrationStatus",
          description:
            "Lista até 50 atletas por estado da inscrição (nome, estado do atleta, modalidades, valor em falta). Usa para «quem é anterior à app?» (legacy) ou «quem tem a inscrição por pagar?» (owed).",
          parameters: {
            type: "object",
            properties: {
              status: {
                type: "string",
                enum: [...REGISTRATION_FILTERS],
                description:
                  "paid = paga; owed = por pagar; legacy = anterior à app; exempt = isenta; none = sem registo; all = todas. Predefinição owed.",
              },
            },
            additionalProperties: false,
          },
        },
      },
    );
  }

  // Read-only list of the editable emails. The assistant never edits or sends emails.
  tools.push({
    type: "function",
    function: {
      name: "listEmailTemplates",
      description:
        "Emails que a app envia (pagamentos, inscrições, conta, avisos): quando são enviados, se foram personalizados ou estão no original e se estão ativos. Só consulta: o assistente não edita nem envia emails.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
  });

  tools.push(...editorTools(flags).filter((tool) => tool.function.name !== "listPublicSponsors"));
  if (!flags.sponsors) return tools;
  tools.push(
    {
      type: "function",
      function: {
        name: "listSponsorsSummary",
        description:
          "Patrocinadores do clube para a direção: nome, escalão, ativo, valor (cêntimos), início e fim. Sem notas internas.",
        parameters: { type: "object", properties: {}, additionalProperties: false },
      },
    },
  );

  return tools;
}

function editorTools(flags: AssistantModuleFlags): LlmToolDefinition[] {
  return editorToolDefinitions().filter((tool) => isToolEnabledByModules(tool.function.name, flags));
}

function editorToolDefinitions(): LlmToolDefinition[] {
  return [
    {
      type: "function",
      function: {
        name: "listModalitiesWithAthleteCounts",
        description:
          "Modalidades do clube com o número de atletas ativos inscritos. Só nomes e totais, sem nomes de pessoas.",
        parameters: { type: "object", properties: {}, additionalProperties: false },
      },
    },
    {
      type: "function",
      function: {
        name: "getClubContentOverview",
        description:
          "Resumo de conteúdos: contagens e títulos recentes de eventos, notícias, galeria, FAQ e horários.",
        parameters: { type: "object", properties: {}, additionalProperties: false },
      },
    },
    {
      type: "function",
      function: {
        name: "listTrainingSchedule",
        description: "Horários de treino por dia da semana, modalidade e nível.",
        parameters: { type: "object", properties: {}, additionalProperties: false },
      },
    },
    {
      type: "function",
      function: {
        name: "listPublicSponsors",
        description:
          "Patrocinadores visíveis: apenas nome, escalão, ativo e website. Nunca valores, datas de contrato ou notas.",
        parameters: { type: "object", properties: {}, additionalProperties: false },
      },
    },
  ];
}

/** @deprecated Prefer {@link buildAssistantTools} with live module flags. */
export const ASSISTANT_TOOLS = buildAssistantTools({
  payments: true,
  membership: true,
  enrollments: true,
  sponsors: true,
});
