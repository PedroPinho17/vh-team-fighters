import { can, isSuperAdmin } from "@vh/shared";
import { SQL_DB_ROLES, SQL_SCHEMAS, adminSqlAccess, publicSqlAccess, type ModuleState } from "./sql-catalog";
import { SQL_DEFAULT_LIMIT, SQL_MAX_LIMIT } from "./sql-validator";
import { SQL_STATEMENT_TIMEOUT_MS } from "./sql-executor";
import { ceilingColumns, type AllowlistRow, type AllowlistScope } from "./sql-allowlist";
import { scopeCeilingIgnoringAccess } from "./sql-allowlist.service";

/**
 * Credentials: never in any view, for any scope, and never switchable. Shown locked on the
 * page so it is clear they exist and stay out.
 */
export const ASSISTANT_ALWAYS_BLOCKED: readonly string[] = [
  "Palavras-passe das contas e os respetivos resumos cifrados",
  "Sessões abertas e códigos de verificação enviados por email",
  "Chaves de entrada sem palavra-passe",
  "Chaves das notificações no telemóvel",
  "Palavra-passe cifrada do email de envio",
  "Chaves e segredos do servidor",
];

export type AccessMapColumn = {
  name: string;
  description: string;
  /** Personal or confidential: off by default, needs a confirmation to switch on. */
  sensitive: boolean;
  enabled: boolean;
};

export type AccessMapView = {
  name: string;
  description: string;
  enabled: boolean;
  columns: AccessMapColumn[];
  /** Modules that must be on (any of them) for the view to be offered. */
  modules: string[];
  /** Offered right now (role areas and module flags). */
  activeNow: boolean;
};

export type AccessMapScope = {
  key: AllowlistScope | "NONE";
  /** The role can use this assistant today. */
  hasAccess: boolean;
  dbRole: string | null;
  schema: string | null;
  views: AccessMapView[];
};

export type AssistantAccessMap = {
  /** Only SUPER_ADMIN may change it. */
  editable: boolean;
  scopes: AccessMapScope[];
  alwaysBlocked: readonly string[];
  limits: { defaultRows: number; maxRows: number; timeoutSeconds: number };
};

function scopeEntry(
  scope: AllowlistScope,
  rows: readonly AllowlistRow[],
  modules: ModuleState,
): AccessMapScope {
  const byView = new Map(rows.map((r) => [r.viewName, r]));
  const live =
    scope === "public" ? publicSqlAccess(modules) : adminSqlAccess(scope, modules);
  const activeNames = new Set((live?.views ?? []).map((v) => v.name));
  const hasAccess = scope === "public" ? true : can(scope, "clube.assistente");
  const dbRole =
    scope === "public"
      ? SQL_DB_ROLES.public
      : scope === "EDITOR"
        ? SQL_DB_ROLES.editor
        : SQL_DB_ROLES.admin;
  return {
    key: scope,
    hasAccess,
    dbRole,
    schema: scope === "public" ? SQL_SCHEMAS.public : SQL_SCHEMAS.admin,
    views: scopeCeilingIgnoringAccess(scope).map((view) => {
      const row = byView.get(view.name);
      const on = new Set(row?.columns ?? []);
      const sensitive = view.sensitive ?? {};
      return {
        name: view.name,
        description: view.description,
        enabled: Boolean(row?.enabled),
        modules: [...(view.modules ?? [])],
        activeNow: hasAccess && activeNames.has(view.name),
        columns: Object.entries(ceilingColumns(view)).map(([name, description]) => ({
          name,
          description,
          sensitive: name in sensitive,
          enabled: on.has(name),
        })),
      };
    }),
  };
}

/**
 * What each assistant can read: the code ceiling (views of the migration) with what is
 * switched on per scope. Built from the same catalog the validator and the executor use.
 */
export function buildAssistantAccessMap(
  rowsByScope: Record<AllowlistScope, readonly AllowlistRow[]>,
  modules: ModuleState,
  actorRole: unknown,
): AssistantAccessMap {
  const order: AllowlistScope[] = ["public", "SUPER_ADMIN", "ADMIN", "PRESIDENT", "EDITOR"];
  return {
    editable: isSuperAdmin(actorRole),
    scopes: [
      ...order.map((scope) => scopeEntry(scope, rowsByScope[scope] ?? [], modules)),
      { key: "NONE", hasAccess: false, dbRole: null, schema: null, views: [] },
    ],
    alwaysBlocked: ASSISTANT_ALWAYS_BLOCKED,
    limits: {
      defaultRows: SQL_DEFAULT_LIMIT,
      maxRows: SQL_MAX_LIMIT,
      timeoutSeconds: SQL_STATEMENT_TIMEOUT_MS / 1000,
    },
  };
}
