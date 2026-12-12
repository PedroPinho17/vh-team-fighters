import { Inject, Injectable, Logger } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource } from "typeorm";
import type { LlmToolDefinition } from "../llm/llm.types";
import { ModulesService } from "../modules/modules.service";
import type { AssistantTable } from "../admin-assistant/assistant.types";
import { KnownNames, type NamePseudonymizer } from "../admin-assistant/pseudonyms";
import {
  SQL_DB_ROLES,
  SQL_SCHEMAS,
  adminSqlAccess,
  dbRoleForQuery,
  describeSqlViews,
  publicSqlAccess,
  type SqlAccess,
} from "./sql-catalog";
import { allowlistScopeForRole, applyAllowlist } from "./sql-allowlist";
import { AssistantSqlAllowlistService } from "./sql-allowlist.service";
import { AssistantSqlExecutor, SqlRunError } from "./sql-executor";
import { SQL_DEFAULT_LIMIT, SQL_MAX_LIMIT, validateAssistantSql } from "./sql-validator";

export const SQL_TOOL_NAME = "consultar_dados";
/** Queries one question may run (each failed attempt counts too). */
export const SQL_CALLS_PER_QUESTION = 4;
/** Rows the model receives; the admin's table keeps up to the query limit. */
export const SQL_LLM_ROW_CAP = 50;
const AUDIT_SQL_CHARS = 2000;
const TITLE_MAX = 80;

export type SqlAuditEntry = {
  sql: string;
  ok: boolean;
  rows?: number;
  views?: string[];
  error?: string;
  /** The query read a personal data view (ran as `vh_assistant_admin_pii`). */
  personalData?: boolean;
};

export type SqlToolOutcome = {
  forLlm: Record<string, unknown>;
  table?: AssistantTable;
  audit: SqlAuditEntry;
};

function titleFrom(value: unknown): string {
  const text = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  return text ? text.slice(0, TITLE_MAX) : "Resultado da consulta";
}

/** `consultar_dados`: validated, read-only SQL over the views of the caller's scope. */
@Injectable()
export class AssistantSqlService {
  private readonly logger = new Logger(AssistantSqlService.name);

  constructor(
    @Inject(AssistantSqlExecutor) private readonly executor: AssistantSqlExecutor,
    @Inject(ModulesService) private readonly modules: ModulesService,
    @InjectDataSource() @Inject(DataSource) private readonly dataSource: DataSource,
    @Inject(AssistantSqlAllowlistService) private readonly allowlist: AssistantSqlAllowlistService,
  ) {}

  /** Code ceiling (role areas + modules) ∩ what the SUPER_ADMIN switched on for the role. */
  async accessForRole(role: unknown): Promise<SqlAccess | null> {
    const scope = allowlistScopeForRole(role);
    if (!scope) return null;
    const ceiling = adminSqlAccess(role, await this.modules.listPublicEnabledMap());
    if (!ceiling) return null;
    const access = applyAllowlist(ceiling, await this.allowlist.rows(scope));
    return access.views.length ? access : null;
  }

  /** Public ceiling (no sensitive column, ever) ∩ the «público» rows of «Acessos do assistente». */
  async publicAccess(): Promise<SqlAccess> {
    const ceiling = publicSqlAccess(await this.modules.listPublicEnabledMap());
    const locked = { ...ceiling, views: ceiling.views.map(({ sensitive: _sensitive, ...view }) => view) };
    return applyAllowlist(locked, await this.allowlist.rows("public"));
  }

  /**
   * The tool as the model sees it. The public chat gets a public wording: no pseudonyms (its
   * views only hold what the public site shows) and a reminder to never show the query.
   */
  toolDefinition(access: SqlAccess): LlmToolDefinition {
    const isPublic = access.scope === "public";
    return {
      type: "function",
      function: {
        name: SQL_TOOL_NAME,
        description: [
          "Consulta só de leitura aos dados do clube, em SQL de PostgreSQL.",
          isPublic
            ? "Usa-a quando o contexto público não chega (listas filtradas, contagens, próximas datas). Só tem o que o site público mostra. Nunca mostres a consulta ao visitante."
            : "Usa-a quando nenhuma outra ferramenta responde (contagens, somas, médias, cruzamentos, listas filtradas).",
          "Regras: uma única instrução SELECT (pode começar por WITH), sem comentários nem ponto e vírgula;",
          "só as vistas e colunas abaixo, sem nome de esquema; junta vistas pelos campos *_id.",
          "Funções permitidas: count, sum, avg, min, max, string_agg, bool_and, bool_or, row_number, rank, lag, lead,",
          "date_trunc, extract, date_part, to_char, now, age, make_date, round, abs, ceil, floor, trunc, coalesce,",
          "nullif, greatest, least, lower, upper, initcap, length, btrim, concat, concat_ws; operadores LIKE/ILIKE, IN, BETWEEN.",
          "Valores *_euros já estão em euros. Faz as contas (SUM, COUNT, AVG) na própria consulta.",
          `Devolve até ${SQL_DEFAULT_LIMIT} linhas (máximo ${SQL_MAX_LIMIT} com «limite»).`,
          ...(isPublic
            ? []
            : ["Os nomes de pessoas chegam como pseudónimos; para filtrar por uma pessoa usa o pseudónimo exatamente como o recebeste."]),
          "Vistas disponíveis:",
          describeSqlViews(access.views),
        ].join("\n"),
        parameters: {
          type: "object",
          properties: {
            sql: { type: "string", description: "A consulta SELECT." },
            titulo: { type: "string", description: "Título curto da tabela de resultados, em português." },
            limite: {
              type: "integer",
              minimum: 1,
              maximum: SQL_MAX_LIMIT,
              description: `Máximo de linhas (por omissão ${SQL_DEFAULT_LIMIT}).`,
            },
          },
          required: ["sql", "titulo"],
          additionalProperties: false,
        },
      },
    };
  }

  /** Names to pseudonymize in SQL results (loaded once per question). */
  async loadKnownNames(): Promise<KnownNames> {
    try {
      const rows = (await this.dataSource.query(
        `SELECT DISTINCT n FROM (
           SELECT "fullName" AS n FROM "Member"
           UNION ALL SELECT "guardianName" FROM "Member"
           UNION ALL SELECT "name" FROM "Person"
           UNION ALL SELECT "name" FROM "Enrollment" WHERE "erasedAt" IS NULL
           UNION ALL SELECT "name" FROM "user"
         ) s WHERE n IS NOT NULL`,
      )) as Array<{ n: string }>;
      return new KnownNames(rows.map((r) => r.n));
    } catch (error) {
      // Without the list we cannot hide names from the model: refuse rather than leak.
      this.logger.error(`Known names unavailable: ${error instanceof Error ? error.message : String(error)}`);
      throw new SqlRunError("A consulta de dados não está disponível agora.", undefined);
    }
  }

  async execute(
    args: Record<string, unknown>,
    access: SqlAccess,
    names: NamePseudonymizer,
    known: KnownNames,
  ): Promise<SqlToolOutcome> {
    const llmSql = typeof args.sql === "string" ? args.sql : "";
    const auditSql = names.pseudonymizeText(llmSql, known).slice(0, AUDIT_SQL_CHARS);
    const realSql = names.restoreSql(llmSql);
    const verdict = await validateAssistantSql(realSql, access, args.limite);
    if (!verdict.ok) {
      // The reason may quote the SQL, where aliases were put back as real names.
      const reason = names.pseudonymizeText(verdict.reason, known);
      return { forLlm: { erro: reason }, audit: { sql: auditSql, ok: false, error: reason } };
    }
    try {
      // Personal data views are readable only by their own Postgres role.
      const dbRole = dbRoleForQuery(access, verdict.views);
      const result = await this.executor.run(verdict.wrapped, { schema: access.schema, dbRole }, verdict.limit);
      const table: AssistantTable = {
        title: titleFrom(args.titulo),
        columns: result.columns,
        rows: result.rows,
        sql: verdict.sql,
        truncated: result.truncated,
      };
      const sent = result.rows.slice(0, SQL_LLM_ROW_CAP);
      const forLlm = names.pseudonymizeValues(
        {
          colunas: result.columns,
          linhas: sent,
          total_linhas: result.rows.length,
          linhas_enviadas: sent.length,
          ...(result.truncated ? { aviso: `Há mais linhas além das ${result.rows.length} devolvidas.` } : {}),
        },
        known,
      );
      // No key-based PII check here: the validator only lets through columns this scope has
      // switched on (sensitive ones only after an explicit SUPER_ADMIN confirmation).
      return {
        forLlm,
        table,
        audit: {
          sql: auditSql,
          ok: true,
          rows: result.rows.length,
          views: verdict.views,
          ...(dbRole === SQL_DB_ROLES.adminPii ? { personalData: true } : {}),
        },
      };
    } catch (error) {
      if (!(error instanceof SqlRunError)) throw error;
      const message = names.pseudonymizeText(error.message, known);
      return { forLlm: { erro: message }, audit: { sql: auditSql, ok: false, error: message } };
    }
  }

  /**
   * Public chat: same validator and executor, always as the public role over `assistant_public`.
   * Refuses any access that is not the public scope. No table and no SQL go back to the
   * visitor; only the rows go to the model. Names in these views are already public (people
   * shown on the site), so nothing is pseudonymized.
   */
  async executePublic(args: Record<string, unknown>, access: SqlAccess): Promise<SqlToolOutcome> {
    const sql = (typeof args.sql === "string" ? args.sql : "").slice(0, AUDIT_SQL_CHARS);
    if (access.scope !== "public" || access.schema !== SQL_SCHEMAS.public || access.dbRole !== SQL_DB_ROLES.public) {
      const reason = "Consulta recusada.";
      return { forLlm: { erro: reason }, audit: { sql, ok: false, error: reason } };
    }
    const verdict = await validateAssistantSql(sql, access, args.limite);
    if (!verdict.ok) {
      return { forLlm: { erro: verdict.reason }, audit: { sql, ok: false, error: verdict.reason } };
    }
    try {
      const result = await this.executor.run(verdict.wrapped, access, verdict.limit);
      const sent = result.rows.slice(0, SQL_LLM_ROW_CAP);
      return {
        forLlm: {
          colunas: result.columns,
          linhas: sent,
          total_linhas: result.rows.length,
          linhas_enviadas: sent.length,
          ...(result.truncated ? { aviso: `Há mais linhas além das ${result.rows.length} devolvidas.` } : {}),
        },
        audit: { sql: verdict.sql, ok: true, rows: result.rows.length, views: verdict.views },
      };
    } catch (error) {
      if (!(error instanceof SqlRunError)) throw error;
      return { forLlm: { erro: error.message }, audit: { sql, ok: false, error: error.message } };
    }
  }
}
