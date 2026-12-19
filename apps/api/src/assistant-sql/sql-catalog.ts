import { can, isAdminOrAbove, type PermissionArea } from "@vh/shared";
import type { ModuleFlagKey } from "@vh/database";

/**
 * What the text-to-SQL tool may read. Mirrors the views created by the migrations
 * `AssistantSqlViews1769600000000` and `AssistantSqlPersonalDataViews1769800000000`
 * (a Postgres spec checks both stay in sync).
 *
 * Access is decided three times, from the outside in:
 * 1. here, from the backoffice permissions (`can(role, area)`) and the module flags;
 * 2. by the SQL validator, which only accepts these views and columns;
 * 3. by Postgres itself: the query runs as a NOLOGIN role that can only read its views.
 *    Personal data lives in separate views (`personalData`) that only
 *    `vh_assistant_admin_pii` can read; the query runs as that role only when it uses one.
 */
export type SqlScopeName = "admin" | "public";

export type SqlViewDef = {
  name: string;
  /** Short pt-PT description given to the model. */
  description: string;
  /** column → short pt-PT description (on by default). */
  columns: Record<string, string>;
  /**
   * Personal / confidential columns (NIF, contacts, notes, IBAN…): part of the ceiling but
   * off until a SUPER_ADMIN turns them on. Only personal data views have them (same list
   * as `ASSISTANT_SENSITIVE_COLUMNS_CURRENT`).
   */
  sensitive?: Record<string, string>;
  /**
   * A personal data view: only `vh_assistant_admin_pii` can read it. Offered only while at
   * least one sensitive column is on; `keys` (to join with the base view) are then always on.
   */
  personalData?: { keys: readonly string[] };
  /**
   * Columns holding a person's name. The validator refuses gluing them into one value
   * (`string_agg`, `concat`, `concat_ws`, `format`, `||`), so each name stays a whole cell.
   */
  personNames?: readonly string[];
  /** Ceiling columns switched off for this scope (filled by the allowlist, never sent to the model). */
  hiddenColumns?: readonly string[];
  /** Backoffice area needed to read the view (admin scope only). */
  area?: PermissionArea;
  /** View only offered while at least one of these modules is on. */
  modules?: readonly ModuleFlagKey[];
  /** View only offered while this module is off. */
  unlessModule?: ModuleFlagKey;
};

export const SQL_SCHEMAS: Record<SqlScopeName, string> = {
  admin: "assistant_admin",
  public: "assistant_public",
};

export const SQL_DB_ROLES = {
  admin: "vh_assistant_admin",
  /** Same views as `admin` plus the personal data views; used only for queries that read them. */
  adminPii: "vh_assistant_admin_pii",
  editor: "vh_assistant_editor",
  public: "vh_assistant_public",
} as const;

export type SqlDbRole = (typeof SQL_DB_ROLES)[keyof typeof SQL_DB_ROLES];

const BILLING_MODULES = ["payments", "membership"] as const satisfies readonly ModuleFlagKey[];

const ID = "identificador interno";

export const ADMIN_SQL_VIEWS: readonly SqlViewDef[] = [
  {
    name: "atletas",
    personNames: ["nome"],
    area: "clube.atletas",
    description: "Atletas e sócios do clube (sem contactos nem dados pessoais sensíveis).",
    columns: {
      id: ID,
      nome: "nome completo",
      numero_socio: "número de sócio",
      e_atleta: "true se treina",
      e_socio: "true se é sócio",
      estado: "ACTIVE, PAUSED ou LEFT",
      ano_nascimento: "ano de nascimento",
      data_entrada: "data de entrada no clube",
      plano_treino_id: "plano de treino (planos.id)",
      plano_socio_id: "plano de quota (planos.id)",
      criado_em: "data de criação do registo",
    },
  },
  {
    name: "atletas_identificacao",
    area: "clube.atletas",
    personalData: { keys: ["id"] },
    description: "Identificação de cada atleta (dados pessoais). Junta com atletas pelo id.",
    columns: { id: "atletas.id" },
    sensitive: {
      data_nascimento: "data de nascimento completa",
      nif: "NIF",
      cartao_cidadao: "número do cartão de cidadão",
    },
  },
  {
    name: "atletas_contactos",
    personNames: ["enc_educacao_nome"],
    area: "clube.atletas",
    personalData: { keys: ["id"] },
    description: "Contactos de cada atleta e do encarregado de educação. Junta com atletas pelo id.",
    columns: { id: "atletas.id" },
    sensitive: {
      email: "email",
      telefone: "telefone",
      morada: "morada",
      enc_educacao_nome: "nome do encarregado de educação",
      enc_educacao_telefone: "telefone do encarregado de educação",
      enc_educacao_email: "email do encarregado de educação",
    },
  },
  {
    name: "atletas_notas",
    area: "clube.atletas",
    personalData: { keys: ["id"] },
    description: "Notas internas de cada atleta. Junta com atletas pelo id.",
    columns: { id: "atletas.id" },
    sensitive: { notas: "notas internas" },
  },
  {
    name: "atleta_modalidades",
    area: "clube.atletas",
    description: "Modalidades de cada atleta.",
    columns: {
      atleta_id: "atletas.id",
      modalidade_id: "modalidades.id",
      inicio: "início na modalidade",
      fim: "fim na modalidade (vazio se ainda treina)",
    },
  },
  {
    name: "cobrancas",
    area: "clube.pagamentos",
    modules: BILLING_MODULES,
    description: "Cobranças (inscrição, mensalidades e quotas) com o valor pago e em falta.",
    columns: {
      id: ID,
      atleta_id: "atletas.id",
      plano_id: "planos.id",
      tipo: "REGISTRATION (inscrição), MONTHLY (mensalidade) ou MEMBERSHIP (quota)",
      periodo: "YYYY-MM, YYYY ou INSCRICAO",
      valor_euros: "valor a pagar em euros",
      pago_euros: "valor já pago em euros",
      em_falta_euros: "valor em falta em euros",
      vencimento: "data de vencimento",
      estado: "PENDING, PARTIAL, PAID ou WAIVED (isenta)",
      valor_ajustado: "true se o valor foi alterado à mão",
      motivo_isencao: "LEGACY ou OTHER quando isenta",
      criado_em: "data de criação",
    },
  },
  {
    name: "cobrancas_notas",
    area: "clube.pagamentos",
    modules: BILLING_MODULES,
    personalData: { keys: ["id"] },
    description: "Motivos escritos à mão nas cobranças. Junta com cobrancas pelo id.",
    columns: { id: "cobrancas.id" },
    sensitive: { motivo_ajuste: "motivo do valor alterado à mão", nota_isencao: "nota da isenção" },
  },
  {
    name: "pagamentos",
    area: "clube.pagamentos",
    modules: BILLING_MODULES,
    description: "Pagamentos registados.",
    columns: {
      id: ID,
      cobranca_id: "cobrancas.id",
      atleta_id: "atletas.id",
      valor_euros: "valor pago em euros",
      metodo: "CASH, MBWAY, TRANSFER, CARD ou OTHER",
      pago_em: "data e hora do pagamento",
      criado_em: "data de registo",
    },
  },
  {
    name: "pagamentos_detalhes",
    area: "clube.pagamentos",
    modules: BILLING_MODULES,
    personalData: { keys: ["id"] },
    description: "Referência e notas de cada pagamento. Junta com pagamentos pelo id.",
    columns: { id: "pagamentos.id" },
    sensitive: { referencia: "referência do pagamento", notas: "notas internas" },
  },
  {
    name: "planos",
    area: "clube.planos",
    description: "Planos de treino e de quota.",
    columns: {
      id: ID,
      nome: "nome do plano",
      tipo: "TRAINING ou MEMBERSHIP",
      ciclo: "MONTHLY ou ANNUAL",
      valor_euros: "preço em euros",
      dia_vencimento: "dia do mês em que vence",
      publico: "true se aparece no site",
      ativo: "true se está ativo",
      ordem: "ordem na lista",
    },
  },
  {
    name: "grupos_preco",
    area: "clube.planos",
    description: "Grupos de preço das modalidades (mensalidades).",
    columns: {
      id: ID,
      nome: "nome do grupo",
      mensalidade_euros: "mensalidade em euros",
      adicional_euros: "valor por modalidade adicional em euros",
      ativo: "true se está ativo",
      valor_por_confirmar: "true se o valor ainda não está confirmado",
      ordem: "ordem na lista",
    },
  },
  {
    name: "inscricoes",
    personNames: ["nome"],
    area: "clube.pedidos_inscricao",
    modules: ["enrollments"],
    description: "Pedidos de inscrição recebidos pelo site (sem contactos nem mensagem).",
    columns: {
      id: ID,
      nome: "nome (vazio se os dados foram apagados)",
      estado: "NEW, SENT, FAILED ou HANDLED",
      consentimento: "true se aceitou a política de privacidade",
      apagada: "true se os dados pessoais foram apagados",
      criado_em: "data do pedido",
    },
  },
  {
    name: "inscricoes_contactos",
    area: "clube.pedidos_inscricao",
    modules: ["enrollments"],
    personalData: { keys: ["id"] },
    description: "Contactos e mensagem de cada pedido de inscrição (vazios se apagados). Junta com inscricoes pelo id.",
    columns: { id: "inscricoes.id" },
    sensitive: { email: "email", telefone: "telefone", mensagem: "mensagem enviada no pedido" },
  },
  {
    name: "graduacoes",
    area: "clube.graduacoes",
    description: "Graduações (faixas/cintos) de cada modalidade.",
    columns: { id: ID, modalidade_id: "modalidades.id", nome: "nome da graduação", ordem: "ordem" },
  },
  {
    name: "graduacoes_atletas",
    area: "clube.graduacoes",
    description: "Graduação atual de cada atleta em cada modalidade.",
    columns: {
      atleta_id: "atletas.id",
      modalidade_id: "modalidades.id",
      graduacao_id: "graduacoes.id",
      promovido_em: "data da última promoção",
      mostrar_no_site: "true se aparece no site",
    },
  },
  {
    name: "graduacoes_atletas_notas",
    area: "clube.graduacoes",
    personalData: { keys: ["atleta_id", "modalidade_id"] },
    description: "Notas internas da graduação de cada atleta. Junta com graduacoes_atletas por atleta_id e modalidade_id.",
    columns: { atleta_id: "atletas.id", modalidade_id: "modalidades.id" },
    sensitive: { notas: "notas internas" },
  },
  {
    name: "exames_graduacao",
    area: "clube.graduacoes",
    description: "Sessões de exame de graduação.",
    columns: {
      id: ID,
      modalidade_id: "modalidades.id",
      titulo: "título",
      data_exame: "data do exame",
      hora: "hora",
      local: "local",
      preco_euros: "preço em euros",
      estado: "estado da sessão",
    },
  },
  {
    name: "exames_graduacao_notas",
    area: "clube.graduacoes",
    personalData: { keys: ["id"] },
    description: "Notas internas das sessões de exame. Junta com exames_graduacao pelo id.",
    columns: { id: "exames_graduacao.id" },
    sensitive: { notas: "notas internas" },
  },
  {
    name: "modalidades",
    area: "site.modalidades",
    description: "Modalidades do clube.",
    columns: {
      id: ID,
      nome: "nome",
      slug: "endereço da página",
      descricao_curta: "descrição curta",
      ordem: "ordem",
      publicada: "true se aparece no site",
      destaque_inicio: "true se está em destaque na página inicial",
      grupo_preco_id: "grupos_preco.id",
    },
  },
  {
    name: "horarios",
    area: "site.horarios",
    description: "Horários de treino semanais.",
    columns: {
      id: ID,
      dia: "MONDAY a SUNDAY",
      inicio: "hora de início (HH:MM)",
      fim: "hora de fim (HH:MM)",
      modalidade_id: "modalidade principal (modalidades.id)",
      nivel: "nível",
      nota: "nota",
      ordem: "ordem",
      publicado: "true se aparece no site",
    },
  },
  {
    name: "horario_modalidades",
    area: "site.horarios",
    description: "Modalidades de cada horário (um horário pode ter várias).",
    columns: { horario_id: "horarios.id", modalidade_id: "modalidades.id" },
  },
  {
    name: "excecoes_horario",
    area: "site.horarios",
    description: "Dias de fecho ou horário especial.",
    columns: {
      id: ID,
      data_inicio: "primeiro dia",
      data_fim: "último dia",
      tipo: "CLOSED (fechado) ou SPECIAL_HOURS (horário especial)",
      titulo: "título",
      nota: "nota",
      hora_inicio: "hora de início especial",
      hora_fim: "hora de fim especial",
      publicada: "true se aparece no site",
    },
  },
  {
    name: "pessoas",
    personNames: ["nome"],
    area: "site.people",
    description: "Lutadores e treinadores mostrados no site.",
    columns: {
      id: ID,
      funcao: "FIGHTER (lutador) ou COACH (treinador)",
      nome: "nome",
      modalidade_id: "modalidade principal (modalidades.id)",
      peso_kg: "peso em kg",
      titulos: "títulos separados por ;",
      anos_experiencia: "anos de experiência",
      graduacao: "graduação",
      campeao_desde: "campeão desde (ano)",
      publicada: "true se aparece no site",
      consentimento_publicacao: "true se autorizou a publicação",
      destaque_inicio: "true se está em destaque na página inicial",
      ordem: "ordem",
    },
  },
  {
    name: "pessoa_modalidades",
    area: "site.people",
    description: "Modalidades de cada lutador ou treinador.",
    columns: { pessoa_id: "pessoas.id", modalidade_id: "modalidades.id" },
  },
  {
    name: "percursos",
    area: "site.people",
    description: "Marcos do percurso de cada lutador ou treinador.",
    columns: {
      id: ID,
      pessoa_id: "pessoas.id",
      ano: "ano",
      titulo: "título",
      detalhe: "detalhe",
      destaque: "true se é um marco em destaque",
      ordem: "ordem manual",
    },
  },
  {
    name: "eventos",
    area: "site.events",
    modules: ["events"],
    description: "Eventos e combates.",
    columns: {
      id: ID,
      titulo: "título",
      data: "data e hora",
      local: "local",
      adversario: "adversário",
      resultado: "resultado",
      publicado: "true se aparece no site",
    },
  },
  {
    name: "noticias",
    area: "site.posts",
    modules: ["news"],
    description: "Notícias.",
    columns: {
      id: ID,
      titulo: "título",
      slug: "endereço da página",
      resumo: "resumo",
      publicada: "true se aparece no site",
      publicada_em: "data de publicação",
      criada_em: "data de criação",
    },
  },
  {
    name: "galeria_albuns",
    area: "site.gallery",
    modules: ["gallery"],
    description: "Álbuns da galeria com o número de fotos.",
    columns: {
      id: ID,
      nome: "nome",
      slug: "endereço da página",
      ordem: "ordem",
      fotos: "número de fotos",
      fotos_publicadas: "número de fotos publicadas",
    },
  },
  {
    name: "galeria_fotos",
    area: "site.gallery",
    modules: ["gallery"],
    description: "Fotos da galeria.",
    columns: {
      id: ID,
      album_id: "galeria_albuns.id (vazio se sem álbum)",
      descricao: "descrição",
      publicada: "true se aparece no site",
      ordem: "ordem",
      criada_em: "data de criação",
    },
  },
  {
    name: "faq",
    area: "site.faq",
    modules: ["faq"],
    description: "Perguntas frequentes.",
    columns: {
      id: ID,
      pergunta: "pergunta",
      resposta: "resposta",
      categoria: "categoria",
      ordem: "ordem",
      publicada: "true se aparece no site",
    },
  },
  {
    name: "patrocinadores",
    area: "site.patrocinadores",
    modules: ["sponsors"],
    description: "Patrocinadores (sem valores).",
    columns: {
      id: ID,
      nome: "nome",
      escalao: "OURO, PRATA ou BRONZE",
      site: "endereço do site",
      ativo: "true se está ativo",
      inicio: "início do patrocínio",
      fim: "fim do patrocínio",
      ordem: "ordem",
    },
  },
  {
    name: "patrocinios_valores",
    area: "clube.pagamentos",
    modules: ["sponsors"],
    description: "Valor de cada patrocínio.",
    columns: {
      patrocinador_id: "patrocinadores.id",
      nome: "nome do patrocinador",
      valor_euros: "valor em euros",
      ativo: "true se está ativo",
    },
  },
  {
    name: "patrocinios_contrapartidas",
    area: "clube.pagamentos",
    modules: ["sponsors"],
    personalData: { keys: ["patrocinador_id"] },
    description: "Contrapartidas combinadas com cada patrocinador. Junta com patrocinios_valores por patrocinador_id.",
    columns: { patrocinador_id: "patrocinadores.id" },
    sensitive: { contrapartidas: "contrapartidas combinadas" },
  },
  {
    name: "instrucoes_pagamento",
    area: "clube.pagamentos",
    modules: BILLING_MODULES,
    description: "Definições de pagamento do clube.",
    columns: { grupo_whatsapp: "nome do grupo do WhatsApp do clube" },
  },
  {
    name: "instrucoes_pagamento_texto",
    area: "clube.pagamentos",
    modules: BILLING_MODULES,
    personalData: { keys: [] },
    description: "Texto das instruções de pagamento do clube (pode ter o IBAN).",
    columns: {},
    sensitive: { instrucoes: "instruções de pagamento (podem ter o IBAN)" },
  },
  {
    name: "utilizadores",
    personNames: ["nome"],
    area: "sistema.utilizadores",
    description: "Contas do backoffice (sem palavras-passe).",
    columns: {
      id: ID,
      nome: "nome",
      funcao: "SUPER_ADMIN, ADMIN, PRESIDENT, EDITOR ou NONE",
      ativo: "true se a conta está ativa",
      criado_em: "data de criação",
    },
  },
  {
    name: "utilizadores_contactos",
    area: "sistema.utilizadores",
    personalData: { keys: ["id"] },
    description: "Email de acesso de cada conta do backoffice. Junta com utilizadores pelo id.",
    columns: { id: "utilizadores.id" },
    sensitive: { email: "email de acesso" },
  },
  {
    name: "historia",
    area: "site.historia",
    modules: ["history"],
    description: "Marcos da história do clube.",
    columns: { id: ID, ano: "ano", titulo: "título", texto: "texto", ordem: "ordem" },
  },
  {
    name: "associacao",
    area: "site.associacao",
    modules: ["association"],
    description: "Publicações da associação (noites temáticas, ementas, atividades).",
    columns: {
      id: ID,
      titulo: "título",
      categoria: "categoria",
      data_evento: "data",
      hora: "hora",
      descricao: "descrição",
      publicado: "true se aparece no site",
      ordem: "ordem",
    },
  },
];

export const PUBLIC_SQL_VIEWS: readonly SqlViewDef[] = [
  {
    name: "modalidades",
    description: "Modalidades publicadas.",
    columns: { id: ID, nome: "nome", slug: "endereço", descricao_curta: "descrição curta", descricao: "descrição", ordem: "ordem" },
  },
  {
    name: "horarios",
    description: "Horários de treino publicados.",
    columns: {
      id: ID,
      dia: "MONDAY a SUNDAY",
      inicio: "hora de início",
      fim: "hora de fim",
      modalidade_id: "modalidades.id",
      nivel: "nível",
      nota: "nota",
      ordem: "ordem",
    },
  },
  {
    name: "horario_modalidades",
    description: "Modalidades de cada horário.",
    columns: { horario_id: "horarios.id", modalidade_id: "modalidades.id" },
  },
  {
    name: "excecoes_horario",
    description: "Dias de fecho ou horário especial.",
    columns: {
      id: ID,
      data_inicio: "primeiro dia",
      data_fim: "último dia",
      tipo: "CLOSED ou SPECIAL_HOURS",
      titulo: "título",
      nota: "nota",
      hora_inicio: "hora de início especial",
      hora_fim: "hora de fim especial",
    },
  },
  {
    name: "planos",
    modules: ["plans"],
    description: "Planos de treino públicos.",
    columns: { id: ID, nome: "nome", descricao: "descrição", ciclo: "MONTHLY ou ANNUAL", valor_euros: "preço em euros", ordem: "ordem" },
  },
  {
    name: "precos",
    unlessModule: "plans",
    description: "Preços das mensalidades por grupo de modalidades.",
    columns: { id: ID, nome: "nome", mensalidade_euros: "mensalidade em euros", adicional_euros: "modalidade adicional em euros", ordem: "ordem" },
  },
  {
    name: "pessoas",
    description: "Lutadores e treinadores publicados.",
    columns: {
      id: ID,
      funcao: "FIGHTER ou COACH",
      nome: "nome",
      modalidade_id: "modalidades.id",
      peso_kg: "peso em kg",
      titulos: "títulos",
      anos_experiencia: "anos de experiência",
      graduacao: "graduação",
      campeao_desde: "campeão desde (ano)",
      ordem: "ordem",
    },
  },
  {
    name: "pessoa_modalidades",
    description: "Modalidades de cada lutador ou treinador.",
    columns: { pessoa_id: "pessoas.id", modalidade_id: "modalidades.id" },
  },
  {
    name: "percursos",
    description: "Percurso de cada lutador ou treinador.",
    columns: { id: ID, pessoa_id: "pessoas.id", ano: "ano", titulo: "título", detalhe: "detalhe", destaque: "destaque", ordem: "ordem" },
  },
  {
    name: "eventos",
    modules: ["events"],
    description: "Eventos publicados.",
    columns: { id: ID, titulo: "título", data: "data", local: "local", descricao: "descrição", adversario: "adversário", resultado: "resultado" },
  },
  {
    name: "noticias",
    modules: ["news"],
    description: "Notícias publicadas.",
    columns: { id: ID, titulo: "título", slug: "endereço", resumo: "resumo", publicada_em: "data de publicação" },
  },
  {
    name: "galeria_albuns",
    modules: ["gallery"],
    description: "Álbuns com fotos publicadas.",
    columns: { id: ID, nome: "nome", slug: "endereço", ordem: "ordem", fotos: "número de fotos" },
  },
  {
    name: "galeria_fotos",
    modules: ["gallery"],
    description: "Fotos publicadas.",
    columns: { id: ID, album_id: "galeria_albuns.id", descricao: "descrição", ordem: "ordem" },
  },
  {
    name: "faq",
    modules: ["faq"],
    description: "Perguntas frequentes publicadas.",
    columns: { id: ID, pergunta: "pergunta", resposta: "resposta", categoria: "categoria", ordem: "ordem" },
  },
  {
    name: "historia",
    modules: ["history"],
    description: "História do clube.",
    columns: { id: ID, ano: "ano", titulo: "título", texto: "texto", ordem: "ordem" },
  },
  {
    name: "associacao",
    modules: ["association"],
    description: "Publicações da associação.",
    columns: { id: ID, titulo: "título", categoria: "categoria", data_evento: "data", hora: "hora", descricao: "descrição", ordem: "ordem" },
  },
];

export type ModuleState = Partial<Record<ModuleFlagKey, boolean>>;

function moduleAllows(view: SqlViewDef, modules: ModuleState): boolean {
  if (view.unlessModule && modules[view.unlessModule]) return false;
  if (!view.modules?.length) return true;
  return view.modules.some((m) => Boolean(modules[m]));
}

export type SqlAccess = {
  scope: SqlScopeName;
  schema: string;
  dbRole: SqlDbRole;
  views: readonly SqlViewDef[];
};

/**
 * Text-to-SQL access for a backoffice user. `null` when the role may not use the
 * assistant at all (NONE, EDITOR — shown as «Membro» — or any unknown role).
 * The view list follows the backoffice areas the role can open; the Postgres role is
 * the content-only one unless the user manages the club.
 */
export function adminSqlAccess(
  role: unknown,
  modules: ModuleState,
  canFn: (role: unknown, area: PermissionArea) => boolean = can,
): SqlAccess | null {
  if (!canFn(role, "clube.assistente")) return null;
  const views = ADMIN_SQL_VIEWS.filter(
    (v) => v.area !== undefined && canFn(role, v.area) && moduleAllows(v, modules),
  );
  if (!views.length) return null;
  const dbRole = isAdminOrAbove(role) ? SQL_DB_ROLES.admin : SQL_DB_ROLES.editor;
  // The content-only Postgres role can only read site views: never offer the others.
  const allowed =
    dbRole === SQL_DB_ROLES.editor ? views.filter((v) => v.area?.startsWith("site.")) : views;
  if (!allowed.length) return null;
  return { scope: "admin", schema: SQL_SCHEMAS.admin, dbRole, views: allowed };
}

/** Names of the views only `vh_assistant_admin_pii` can read. */
export const PERSONAL_DATA_VIEW_NAMES: ReadonlySet<string> = new Set(
  ADMIN_SQL_VIEWS.filter((v) => v.personalData).map((v) => v.name),
);

/**
 * Postgres role for one validated query: the personal data role only when the admin scope
 * runs a query that reads a personal data view (offered only when switched on); otherwise
 * the scope's own role, which Postgres refuses on those views.
 */
export function dbRoleForQuery(access: Pick<SqlAccess, "dbRole" | "views">, usedViews: readonly string[]): SqlDbRole {
  if (access.dbRole !== SQL_DB_ROLES.admin) return access.dbRole;
  const offered = new Set(access.views.filter((v) => v.personalData).map((v) => v.name));
  return usedViews.some((name) => offered.has(name)) ? SQL_DB_ROLES.adminPii : access.dbRole;
}

/** Text-to-SQL access for the public assistant: published content only. */
export function publicSqlAccess(modules: ModuleState): SqlAccess {
  return {
    scope: "public",
    schema: SQL_SCHEMAS.public,
    dbRole: SQL_DB_ROLES.public,
    views: PUBLIC_SQL_VIEWS.filter((v) => moduleAllows(v, modules)),
  };
}

/** Two or more codes (`ACTIVE, PAUSED ou LEFT`): the only copy of the values a filter needs. */
const VALUE_LIST = /\b[A-Z][A-Z0-9_]{2,}\b.*\b[A-Z][A-Z0-9_]{2,}\b/;
/** The view a `*_id` column joins to (`planos.id`). */
const JOIN_TARGET = /\b[a-z_]+\.id\b/;

/** `estado[ACTIVE, PAUSED ou LEFT]`, `plano_socio_id[planos.id]`, or just the name. */
function compactColumn(name: string, description: string): string {
  if (VALUE_LIST.test(description)) return `${name}[${description}]`;
  const join = JOIN_TARGET.exec(description);
  return join ? `${name}[${join[0]}]` : name;
}

/**
 * One line per view, `name(col1, col2, …): description`, built only from what the access
 * offers (after the allowlist: switched-off and hidden columns are not in `columns`). Column
 * descriptions are dropped, except the ones that hold the only copy of the allowed values
 * (`ACTIVE, PAUSED ou LEFT`) or of the view a `*_id` joins to: without them the model would
 * guess the values of a WHERE clause.
 */
export function describeSqlViews(views: readonly SqlViewDef[]): string {
  return views
    .map((v) => {
      const cols = Object.entries(v.columns)
        .map(([name, desc]) => compactColumn(name, desc))
        .join(", ");
      return `${v.name}(${cols}): ${v.description}`;
    })
    .join("\n");
}
