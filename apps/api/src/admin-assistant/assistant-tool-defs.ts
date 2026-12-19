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
      "TRAINING = mensalidades de atletas; MEMBERSHIP = quotas de sócios.",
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
            "Resumo das cobranças: previsto, pago, pendente e em atraso (contagens e euros).",
          parameters: {
            type: "object",
            properties: {
              period: {
                type: "string",
                description: "YYYY-MM (mês) ou YYYY (ano).",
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
            "Até 50 cobranças por pagar (PENDING/PARTIAL): nome, tipo, período e valores.",
          parameters: {
            type: "object",
            properties: {
              period: { type: "string", description: "YYYY-MM ou YYYY." },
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
            "Até 50 cobranças em atraso (vencimento UTC passado, por pagar).",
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
            "Procura membros por nome aproximado (máx. 10): estado, modalidades, inscrição, plano de quota e cobranças recentes.",
          parameters: {
            type: "object",
            properties: {
              name: { type: "string", description: "Nome ou parte do nome." },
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
          description: "Conta atletas e/ou sócios ativos (ACTIVE).",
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
            "Receitas recebidas por mês entre from e to (máx. 24 meses).",
          parameters: {
            type: "object",
            properties: {
              from: { type: "string", description: "YYYY-MM." },
              to: { type: "string", description: "YYYY-MM." },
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
          "Últimas inscrições do site (máx. 25): nome, estado, data e se já é atleta.",
        parameters: {
          type: "object",
          properties: {
            limit: { type: "integer", description: "1 a 25 (10 por omissão)." },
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
          "Atletas ou sócios que pagaram ou estão em falta num mês (máx. 100), sem dados pessoais.",
        parameters: {
          type: "object",
          properties: {
            period: { type: "string", description: "YYYY-MM (por omissão o mês atual em Lisboa)." },
            paymentStatus: {
              type: "string",
              enum: ["all", "paid", "unpaid"],
              description: "paid = pagaram; unpaid = em falta ou parcial; all = todos.",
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
          "Últimas notificações enviadas (email, WhatsApp, grupo): data, canal, público, modelo e totais. Só leitura.",
        parameters: {
          type: "object",
          properties: {
            limit: { type: "integer", minimum: 1, maximum: 20, description: "1 a 20 (10 por omissão)." },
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
        "Preço de cada modalidade (grupo, mensalidade, valor como adicional, taxa de inscrição) e como se calcula a mensalidade.",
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
            "Inscrições dos atletas por estado: pagas, por pagar (com o total em falta), anteriores à app, isentas e sem registo.",
          parameters: { type: "object", properties: {}, additionalProperties: false },
        },
      },
      {
        type: "function",
        function: {
          name: "listAthletesByRegistrationStatus",
          description:
            "Até 50 atletas por estado da inscrição: nome, estado, modalidades e valor em falta.",
          parameters: {
            type: "object",
            properties: {
              status: {
                type: "string",
                enum: [...REGISTRATION_FILTERS],
                description:
                  "paid = paga; owed = por pagar (por omissão); legacy = anterior à app; exempt = isenta; none = sem registo; all = todas.",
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
        "Emails automáticos da app: quando são enviados, se foram personalizados e se estão ativos. Só leitura.",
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
          "Patrocinadores (direção): nome, escalão, ativo, valor em cêntimos, início e fim; sem notas.",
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
          "Modalidades com o número de atletas ativos (só totais, sem nomes de pessoas).",
        parameters: { type: "object", properties: {}, additionalProperties: false },
      },
    },
    {
      type: "function",
      function: {
        name: "getClubContentOverview",
        description:
          "Contagens e títulos recentes de eventos, notícias, galeria, FAQ e horários.",
        parameters: { type: "object", properties: {}, additionalProperties: false },
      },
    },
    {
      type: "function",
      function: {
        name: "listTrainingSchedule",
        description: "Horários de treino por dia, modalidade e nível.",
        parameters: { type: "object", properties: {}, additionalProperties: false },
      },
    },
    {
      type: "function",
      function: {
        name: "listPublicSponsors",
        description:
          "Patrocinadores visíveis: nome, escalão, ativo e site (sem valores, contratos nem notas).",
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
