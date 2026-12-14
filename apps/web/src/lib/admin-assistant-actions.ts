import type { AssistantTable } from "@/lib/assistant";

/**
 * Follow-up actions under an assistant reply. They only navigate or download: none of them
 * writes anything (no POST, no email sent). «Preparar lembrete» opens the overdue reminder in
 * the Emails module, where nothing is sent until someone chooses to.
 */
export type AssistantActions = {
  /** «Abrir em {módulo}», with the filters that match the answer. */
  open: { module: string; href: string } | null;
  /** Tables that «Exportar CSV» downloads (built in the browser from the rows shown). */
  csv: AssistantTable[];
  /** «Preparar lembrete por email» → the overdue payment email in the Emails module. */
  reminderHref: string | null;
};

export const PAYMENT_REMINDER_EMAIL_HREF = "/admin/emails/payment_overdue";

type ModuleLink = { module: string; href: string };

const PAYMENTS: ModuleLink = { module: "Pagamentos", href: "/admin/pagamentos" };

/** Where each read tool's data lives in the backoffice (with filters in the URL). */
const TOOL_MODULE: Record<string, ModuleLink> = {
  listOverdueMembers: { module: "Pagamentos", href: "/admin/pagamentos?atraso=1" },
  listUnpaidMembers: { module: "Pagamentos", href: "/admin/pagamentos?estado=PENDING" },
  getPaymentSummary: PAYMENTS,
  getRevenueByMonth: PAYMENTS,
  listAthletesByPaymentStatus: PAYMENTS,
  getMemberStatus: { module: "Sócios", href: "/admin/socios" },
  listRecentEnrollments: { module: "Pedidos de inscrição", href: "/admin/enrollments" },
  getRegistrationSummary: { module: "Inscritos", href: "/admin/inscritos" },
  listAthletesByRegistrationStatus: { module: "Inscritos", href: "/admin/inscritos" },
};

/** Tools whose answer is a list of people who owe money: a reminder makes sense. */
const REMINDER_TOOLS = new Set(["listOverdueMembers", "listUnpaidMembers"]);

/** Free questions (SQL): the module from the views the query reads. */
function moduleFromSql(sql: string): ModuleLink | null {
  const text = sql.toLowerCase();
  if (/atraso|overdue/.test(text) && /cobranca|mensalidade|charge|pagamento/.test(text)) {
    return { module: "Pagamentos", href: "/admin/pagamentos?atraso=1" };
  }
  if (/cobranca|mensalidade|pagamento|receita|charge/.test(text)) return PAYMENTS;
  if (/\bsocio|quota/.test(text)) return { module: "Sócios", href: "/admin/socios" };
  if (/pedido|enrollment/.test(text)) return { module: "Pedidos de inscrição", href: "/admin/enrollments" };
  if (/inscrito|inscricao|registration/.test(text)) return { module: "Inscritos", href: "/admin/inscritos" };
  return null;
}

export function assistantActions(turn: { toolsUsed: readonly string[]; tables: readonly AssistantTable[] }): AssistantActions {
  let open: ModuleLink | null = null;
  for (const tool of turn.toolsUsed) {
    open = TOOL_MODULE[tool] ?? null;
    if (open) break;
  }
  if (!open) {
    for (const table of turn.tables) {
      open = table.sql ? moduleFromSql(table.sql) : null;
      if (open) break;
    }
  }
  const owes =
    turn.toolsUsed.some((t) => REMINDER_TOOLS.has(t)) ||
    turn.tables.some((t) => t.sql && /atraso|overdue/i.test(t.sql) && t.rows.length > 0);
  return {
    open,
    csv: turn.tables.filter((t) => t.rows.length > 0),
    reminderHref: owes ? PAYMENT_REMINDER_EMAIL_HREF : null,
  };
}

const TOOL_LABEL: Record<string, string> = {
  getPaymentSummary: "Resumo de cobranças",
  listUnpaidMembers: "Cobranças por pagar",
  listOverdueMembers: "Cobranças em atraso",
  getMemberStatus: "Estado de um membro",
  countActiveMembers: "Contagem de membros ativos",
  getRevenueByMonth: "Receitas por mês",
  listRecentEnrollments: "Pedidos de inscrição recentes",
  listAthletesByPaymentStatus: "Pagantes e em falta num mês",
  listRecentNotifications: "Notificações enviadas",
  listModalityPrices: "Preços das modalidades",
  getRegistrationSummary: "Resumo das inscrições",
  listAthletesByRegistrationStatus: "Atletas por estado da inscrição",
  listEmailTemplates: "Modelos de email",
  listSponsorsSummary: "Patrocinadores",
  listModalitiesWithAthleteCounts: "Atletas por modalidade",
  getClubContentOverview: "Conteúdos do site",
  listTrainingSchedule: "Horário de treinos",
  listPublicSponsors: "Patrocinadores públicos",
  consultar_dados: "Consulta de leitura (SQL)",
  searchDocuments: "Documentos do clube",
};

/** pt-PT name of a read tool, for «Como cheguei a esta resposta». */
export function assistantToolLabel(tool: string): string {
  return TOOL_LABEL[tool] ?? tool;
}

/** «1 consulta de leitura» / «3 consultas de leitura». */
export function readQueriesLabel(count: number): string {
  return count === 1 ? "1 consulta de leitura" : `${count} consultas de leitura`;
}
