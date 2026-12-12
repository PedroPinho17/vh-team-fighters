import { ASSISTANT_SCOPES } from "@vh/database";
import type { SqlAccess, SqlViewDef } from "./sql-catalog";

export type AllowlistScope = (typeof ASSISTANT_SCOPES)[number];

export type AllowlistRow = { viewName: string; enabled: boolean; columns: readonly string[] };

/**
 * Credentials are never business data: no scope can ever switch on a column whose name
 * looks like one, even if a future view exposed it by mistake.
 */
export const CREDENTIAL_COLUMN_RE = /(pass(word|wd)?|senha|hash|token|secret|segredo|cipher|auth_?tag|api_?key|chave|^iv$)/i;

export function isAllowlistScope(value: unknown): value is AllowlistScope {
  return typeof value === "string" && (ASSISTANT_SCOPES as readonly string[]).includes(value);
}

/** Allowlist key of a backoffice role (PRESIDENT keeps its own list). */
export function allowlistScopeForRole(role: unknown): AllowlistScope | null {
  return typeof role === "string" && role !== "public" && isAllowlistScope(role) ? role : null;
}

/** Every column of a ceiling view (normal and sensitive), with its description. */
export function ceilingColumns(view: SqlViewDef): Record<string, string> {
  return { ...view.columns, ...(view.sensitive ?? {}) };
}

/**
 * Ceiling ∩ allowlist. A view without a row is off; columns outside the ceiling or that
 * look like credentials are dropped; columns switched off go to `hiddenColumns` so the
 * validator can refuse them by name.
 */
export function applyAllowlist(access: SqlAccess, rows: readonly AllowlistRow[]): SqlAccess {
  const byView = new Map(rows.map((r) => [r.viewName, r]));
  const views: SqlViewDef[] = [];
  for (const view of access.views) {
    const row = byView.get(view.name);
    if (!row?.enabled) continue;
    const ceiling = ceilingColumns(view);
    const on = new Set(row.columns.filter((c) => c in ceiling && !CREDENTIAL_COLUMN_RE.test(c)));
    if (view.personalData) {
      // Only offered for its personal data; the join keys come with it.
      if (![...on].some((c) => c in (view.sensitive ?? {}))) continue;
      for (const key of view.personalData.keys) on.add(key);
    }
    if (!on.size) continue;
    const columns: Record<string, string> = {};
    for (const [name, description] of Object.entries(ceiling)) if (on.has(name)) columns[name] = description;
    views.push({
      ...view,
      columns,
      hiddenColumns: Object.keys(ceiling).filter((c) => !on.has(c)),
    });
  }
  return { ...access, views };
}
