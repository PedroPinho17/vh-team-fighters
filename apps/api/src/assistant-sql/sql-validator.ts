import { parse } from "libpg-query";
import type { SqlViewDef } from "./sql-catalog";

/**
 * Validates SQL written by the model before it ever reaches Postgres, using Postgres' own
 * parser (libpg-query), so what we check is exactly what the server would run.
 *
 * Allowlist, not blocklist: one SELECT (or WITH … SELECT), only the scope's views and
 * columns, only listed node types, functions, operators and casts. Anything unknown is
 * refused. The database role and the read-only transaction are a second, independent wall.
 */

export const SQL_MAX_LENGTH = 4000;
export const SQL_DEFAULT_LIMIT = 100;
export const SQL_MAX_LIMIT = 500;

export type SqlValidationScope = {
  schema: string;
  views: readonly SqlViewDef[];
};

export type SqlValidationResult =
  | { ok: true; sql: string; wrapped: string; limit: number; views: string[] }
  | { ok: false; reason: string };

/** Parse-tree node types a read query may contain. */
const ALLOWED_NODES = new Set([
  "SelectStmt",
  "ResTarget",
  "ColumnRef",
  "String",
  "A_Const",
  "A_Star",
  "A_Expr",
  "BoolExpr",
  "FuncCall",
  "TypeCast",
  "TypeName",
  "NullTest",
  "BooleanTest",
  "SubLink",
  "RangeVar",
  "RangeSubselect",
  "JoinExpr",
  "SortBy",
  "CommonTableExpr",
  "WithClause",
  "CaseExpr",
  "CaseWhen",
  "CoalesceExpr",
  "MinMaxExpr",
  "SQLValueFunction",
  "List",
  "GroupingSet",
  "Integer",
  "Float",
  "Boolean",
  "WindowDef",
  "Alias",
]);

/** Fields that turn a SELECT into something else (SELECT INTO, FOR UPDATE, VALUES). */
const FORBIDDEN_FIELDS = new Set(["intoClause", "lockingClause", "valuesLists"]);

/** Functions the model may call (all read-only, no I/O, no settings, no catalogs). */
export const ALLOWED_FUNCTIONS = new Set([
  // aggregates
  "count",
  "sum",
  "avg",
  "min",
  "max",
  "bool_and",
  "bool_or",
  "string_agg",
  // window
  "row_number",
  "rank",
  "dense_rank",
  "lag",
  "lead",
  // dates
  "date_trunc",
  "date_part",
  "extract",
  "now",
  "age",
  "to_char",
  "make_date",
  // numbers
  "round",
  "abs",
  "ceil",
  "ceiling",
  "floor",
  "trunc",
  // text that never cuts a name
  "lower",
  "upper",
  "initcap",
  "length",
  "char_length",
  "btrim",
  "ltrim",
  "rtrim",
  "concat",
  "concat_ws",
]);

/** Trim functions: only the one-argument form (spaces), never a set of letters to cut. */
const TRIM_FUNCTIONS = new Set(["btrim", "ltrim", "rtrim"]);

/** Functions that glue values into one text: never applied to a person's name. */
const GLUE_FUNCTIONS = new Set(["string_agg", "concat", "concat_ws", "format"]);

export const NAME_GLUE_REFUSED =
  "Não é permitido juntar nomes de pessoas num só valor (string_agg, concat, ||). Pede um nome por linha.";

/** Cast target types (pg_catalog names). No reg* types, no oids. */
const ALLOWED_CASTS = new Set([
  "int2",
  "int4",
  "int8",
  "integer",
  "int",
  "bigint",
  "smallint",
  "numeric",
  "decimal",
  "float4",
  "float8",
  "real",
  "text",
  "varchar",
  "bool",
  "boolean",
  "date",
  "timestamp",
  "timestamptz",
  "interval",
  "time",
]);

const ALLOWED_OPERATORS = new Set([
  "=",
  "<>",
  "!=",
  "<",
  ">",
  "<=",
  ">=",
  "+",
  "-",
  "*",
  "/",
  "%",
  "||",
  "~~",
  "!~~",
  "~~*",
  "!~~*",
  "BETWEEN",
  "NOT BETWEEN",
]);

const ALLOWED_EXPR_KINDS = new Set([
  "AEXPR_OP",
  "AEXPR_OP_ANY",
  "AEXPR_OP_ALL",
  "AEXPR_DISTINCT",
  "AEXPR_NOT_DISTINCT",
  "AEXPR_NULLIF",
  "AEXPR_IN",
  "AEXPR_LIKE",
  "AEXPR_ILIKE",
  "AEXPR_BETWEEN",
  "AEXPR_NOT_BETWEEN",
]);

const ALLOWED_SQL_VALUE_FUNCTIONS = new Set([
  "SVFOP_CURRENT_DATE",
  "SVFOP_CURRENT_TIME",
  "SVFOP_CURRENT_TIME_N",
  "SVFOP_CURRENT_TIMESTAMP",
  "SVFOP_CURRENT_TIMESTAMP_N",
  "SVFOP_LOCALTIME",
  "SVFOP_LOCALTIME_N",
  "SVFOP_LOCALTIMESTAMP",
  "SVFOP_LOCALTIMESTAMP_N",
]);

class Rejected extends Error {}

function reject(reason: string): never {
  throw new Rejected(reason);
}

type Json = Record<string, unknown>;

function strings(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  return list.map((item) => {
    const s = (item as { String?: { sval?: string } })?.String?.sval;
    return typeof s === "string" ? s : "";
  });
}

/** `[name]` or `["pg_catalog", name]` → name; anything else (other schemas) is refused. */
function builtinName(names: string[], what: string): string {
  if (names.length === 1 && names[0]) return names[0];
  if (names.length === 2 && names[0] === "pg_catalog" && names[1]) return names[1];
  reject(`${what}: não são permitidos nomes com esquema (${names.join(".")}).`);
}

/** Pre-parse text checks: cheap, and they close tricks the parser would accept. */
function checkText(raw: string): string {
  if (typeof raw !== "string") reject("Falta a consulta SQL.");
  let sql = raw.trim();
  if (!sql) reject("Falta a consulta SQL.");
  if (sql.length > SQL_MAX_LENGTH) reject(`A consulta é demasiado longa (máximo ${SQL_MAX_LENGTH} caracteres).`);
  sql = sql.replace(/;\s*$/, "").trim();
  if (sql.includes("\0")) reject("Caracteres inválidos na consulta.");
  if (sql.includes(";")) reject("Só é permitida uma instrução, sem ponto e vírgula.");
  if (sql.includes("--") || sql.includes("/*") || sql.includes("*/")) {
    reject("Comentários não são permitidos.");
  }
  if (sql.includes("$")) reject("Parâmetros e texto entre $ não são permitidos.");
  return sql;
}

type ViewColumns = {
  /** Columns switched on for this scope. */
  enabled: Set<string>;
  /** Every column the view has (on or off). */
  known: Set<string>;
};

type Ctx = {
  schema: string;
  views: Map<string, ViewColumns>;
  /** Table alias (or bare view name) → views it may stand for. */
  relationAliases: Map<string, Set<string>>;
  cteNames: Set<string>;
  aliasNames: Set<string>;
  allColumns: Set<string>;
  usedViews: Set<string>;
  /** First pass checks relations only, so «which table» errors win over «which column». */
  columnsPass: boolean;
};

/** First pass: names the query itself defines (CTEs, output aliases, table aliases). */
function collectNames(node: unknown, ctx: Ctx): void {
  if (Array.isArray(node)) {
    for (const child of node) collectNames(child, ctx);
    return;
  }
  if (!node || typeof node !== "object") return;
  const obj = node as Json;
  for (const [key, value] of Object.entries(obj)) {
    if (key === "CommonTableExpr" && value && typeof value === "object") {
      const cte = value as Json;
      if (typeof cte.ctename === "string") ctx.cteNames.add(cte.ctename);
      for (const col of strings(cte.aliascolnames)) ctx.aliasNames.add(col);
    }
    if (key === "ResTarget" && value && typeof value === "object") {
      const name = (value as Json).name;
      if (typeof name === "string") ctx.aliasNames.add(name);
    }
    if (key === "RangeVar" && value && typeof value === "object") {
      const rv = value as Json;
      const relname = typeof rv.relname === "string" ? rv.relname : "";
      if (ctx.views.has(relname) && (!rv.schemaname || rv.schemaname === ctx.schema)) {
        const alias = (rv.alias as Json | undefined)?.aliasname;
        for (const name of [relname, typeof alias === "string" ? alias : relname]) {
          const set = ctx.relationAliases.get(name) ?? new Set<string>();
          set.add(relname);
          ctx.relationAliases.set(name, set);
        }
      }
    }
    if ((key === "alias" || key === "Alias") && value && typeof value === "object") {
      const alias = value as Json;
      if (typeof alias.aliasname === "string") ctx.aliasNames.add(alias.aliasname);
      for (const col of strings(alias.colnames)) ctx.aliasNames.add(col);
    }
    collectNames(value, ctx);
  }
}

function checkNode(tag: string, body: Json, ctx: Ctx): void {
  switch (tag) {
    case "SelectStmt": {
      const withClause = body.withClause as Json | undefined;
      if (withClause?.recursive) reject("Consultas recursivas (WITH RECURSIVE) não são permitidas.");
      return;
    }
    case "WithClause":
      if (body.recursive) reject("Consultas recursivas (WITH RECURSIVE) não são permitidas.");
      return;
    case "RangeVar": {
      if (body.catalogname) reject("Referência a outra base de dados não é permitida.");
      const relname = String(body.relname ?? "");
      if (body.schemaname && body.schemaname !== ctx.schema) {
        reject(`Só podes consultar as vistas indicadas (não ${body.schemaname}.${relname}).`);
      }
      if (relname.toLowerCase().startsWith("pg_")) reject(`A tabela ${relname} não é permitida.`);
      if (!body.schemaname && ctx.cteNames.has(relname)) return;
      if (!ctx.views.has(relname)) reject(`A vista ${relname} não existe ou não está disponível.`);
      ctx.usedViews.add(relname);
      return;
    }
    case "ColumnRef": {
      if (!ctx.columnsPass) return;
      const fields = Array.isArray(body.fields) ? (body.fields as Json[]) : [];
      if (fields.length < 1 || fields.length > 2) reject("Referência de coluna inválida.");
      // `*` would also return columns switched off for this scope.
      if (fields.some((f) => f && "A_Star" in f)) reject("Indica as colunas que queres; * não é permitido.");
      const parts = strings(fields);
      const name = parts[parts.length - 1];
      if (!name) reject("Referência de coluna inválida.");
      if (parts.length === 2) {
        const views = ctx.relationAliases.get(parts[0]!);
        if (views?.size) {
          for (const view of views) {
            if (!ctx.views.get(view)?.enabled.has(name)) {
              reject(`A coluna ${name} não está disponível em ${view}.`);
            }
          }
          return;
        }
      } else {
        // A bare table name or alias would return the whole row, switched-off columns included.
        if (ctx.relationAliases.has(name)) reject("Indica as colunas que queres; a linha inteira não é permitida.");
        for (const view of ctx.usedViews) {
          const cols = ctx.views.get(view);
          if (cols && cols.known.has(name) && !cols.enabled.has(name)) {
            reject(`A coluna ${name} não está disponível em ${view}.`);
          }
        }
      }
      if (!ctx.allColumns.has(name) && !ctx.aliasNames.has(name)) {
        reject(`A coluna ${name} não existe nas vistas disponíveis.`);
      }
      return;
    }
    case "FuncCall": {
      const name = builtinName(strings(body.funcname), "Função").toLowerCase();
      if (!ALLOWED_FUNCTIONS.has(name)) reject(`A função ${name} não é permitida.`);
      if (body.func_variadic) reject("Funções variádicas não são permitidas.");
      // A second argument would cut letters off a name (`btrim(nome, 'A')`).
      if (TRIM_FUNCTIONS.has(name) && (Array.isArray(body.args) ? body.args.length : 0) !== 1) {
        reject(`A função ${name} só aceita um argumento.`);
      }
      return;
    }
    case "TypeCast":
      return;
    case "TypeName": {
      const name = builtinName(strings(body.names), "Tipo").toLowerCase();
      if (!ALLOWED_CASTS.has(name)) reject(`A conversão para ${name} não é permitida.`);
      if (Array.isArray(body.typmods) && body.typmods.length && name !== "numeric" && name !== "decimal") {
        reject("Conversões com tamanho só são permitidas em numeric.");
      }
      if (Array.isArray(body.arrayBounds) && body.arrayBounds.length) reject("Listas (arrays) não são permitidas.");
      return;
    }
    case "A_Expr": {
      const kind = String(body.kind ?? "");
      if (!ALLOWED_EXPR_KINDS.has(kind)) reject("Esse operador não é permitido.");
      const names = strings(body.name);
      const op = names.length === 1 ? names[0] : "";
      if (!op || !ALLOWED_OPERATORS.has(op)) reject(`O operador ${names.join(".")} não é permitido.`);
      return;
    }
    case "SQLValueFunction":
      if (!ALLOWED_SQL_VALUE_FUNCTIONS.has(String(body.op ?? ""))) reject("Essa função de sistema não é permitida.");
      return;
    case "CommonTableExpr": {
      const name = String(body.ctename ?? "");
      if (name.toLowerCase().startsWith("pg_")) reject(`O nome ${name} não é permitido.`);
      return;
    }
    default:
      return;
  }
}

function walk(node: unknown, ctx: Ctx, depth: number): void {
  if (depth > 200) reject("A consulta é demasiado complexa.");
  if (Array.isArray(node)) {
    for (const child of node) walk(child, ctx, depth + 1);
    return;
  }
  if (!node || typeof node !== "object") return;
  for (const [key, value] of Object.entries(node as Json)) {
    if (FORBIDDEN_FIELDS.has(key)) {
      if (key === "intoClause") reject("SELECT INTO não é permitido.");
      if (key === "lockingClause") reject("FOR UPDATE / FOR SHARE não são permitidos.");
      reject("VALUES não é permitido; consulta as vistas.");
    }
    if (/^[A-Z]/.test(key)) {
      if (!ALLOWED_NODES.has(key)) reject(`Construção SQL não permitida (${key}).`);
      checkNode(key, (value ?? {}) as Json, ctx);
    } else if (key === "typeName" && value && typeof value === "object") {
      checkNode("TypeName", value as Json, ctx);
    } else if ((key === "larg" || key === "rarg") && value && typeof value === "object" && "targetList" in (value as Json)) {
      checkNode("SelectStmt", value as Json, ctx);
    } else if (key === "withClause" && value && typeof value === "object") {
      checkNode("WithClause", value as Json, ctx);
    }
    walk(value, ctx, depth + 1);
  }
}

/** True when the subtree reads one of these column / alias names. */
function readsAny(node: unknown, names: ReadonlySet<string>): boolean {
  if (!names.size || !node || typeof node !== "object") return false;
  if (Array.isArray(node)) return node.some((child) => readsAny(child, names));
  for (const [key, value] of Object.entries(node as Json)) {
    if (key === "ColumnRef" && value && typeof value === "object") {
      const parts = strings((value as Json).fields);
      const last = parts[parts.length - 1];
      if (last && names.has(last)) return true;
    }
    if (readsAny(value, names)) return true;
  }
  return false;
}

/** Names Postgres may give an output column without `AS` (its function, column or type). */
const IMPLICIT_COLUMN_NAMES = ["?column?", "case", "coalesce", "greatest", "least", "nullif"];

function implicitColumnNames(val: unknown): string[] {
  const out = [...IMPLICIT_COLUMN_NAMES];
  const node = (val ?? {}) as Json;
  if (node.ColumnRef) out.push(strings((node.ColumnRef as Json).fields).pop() ?? "");
  if (node.FuncCall) out.push((strings((node.FuncCall as Json).funcname).pop() ?? "").toLowerCase());
  if (node.TypeCast) {
    const cast = node.TypeCast as Json;
    out.push(...implicitColumnNames(cast.arg), strings((cast.typeName as Json | undefined)?.names).pop() ?? "");
  }
  return out;
}

/**
 * Names that carry a person's name in this query: the name columns of the views it uses,
 * plus every output alias, CTE column or subquery column computed from one of them.
 */
function personNameRefs(stmt: Json, scope: SqlValidationScope, used: ReadonlySet<string>): Set<string> {
  const tainted = new Set<string>();
  for (const view of scope.views) {
    if (used.has(view.name)) for (const column of view.personNames ?? []) tainted.add(column);
  }
  if (!tainted.size) return tainted;
  const spread = (node: unknown): boolean => {
    if (!node || typeof node !== "object") return false;
    if (Array.isArray(node)) return node.map(spread).some(Boolean);
    let changed = false;
    const mark = (names: string[]) => {
      for (const name of names) {
        if (name && !tainted.has(name)) {
          tainted.add(name);
          changed = true;
        }
      }
    };
    for (const [key, value] of Object.entries(node as Json)) {
      const body = (value ?? {}) as Json;
      if (key === "ResTarget" && readsAny(body.val, tainted)) {
        mark(typeof body.name === "string" ? [body.name] : implicitColumnNames(body.val));
      }
      if (key === "CommonTableExpr" && readsAny(body.ctequery, tainted)) mark(strings(body.aliascolnames));
      if (key === "RangeSubselect" && readsAny(body.subquery, tainted)) {
        mark(strings((body.alias as Json | undefined)?.colnames));
      }
      if (spread(value)) changed = true;
    }
    return changed;
  };
  for (let i = 0; i < 20 && spread(stmt); i += 1);
  return tainted;
}

/** Refuses gluing person names into one value, where a name would no longer be a whole cell. */
function checkNameGlue(node: unknown, tainted: ReadonlySet<string>): void {
  if (!tainted.size || !node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const child of node) checkNameGlue(child, tainted);
    return;
  }
  for (const [key, value] of Object.entries(node as Json)) {
    const body = (value ?? {}) as Json;
    if (key === "FuncCall") {
      const name = strings(body.funcname).pop()?.toLowerCase() ?? "";
      if (GLUE_FUNCTIONS.has(name) && readsAny(body.args, tainted)) reject(NAME_GLUE_REFUSED);
    }
    if (key === "A_Expr" && strings(body.name).includes("||")) {
      if (readsAny(body.lexpr, tainted) || readsAny(body.rexpr, tainted)) reject(NAME_GLUE_REFUSED);
    }
    checkNameGlue(value, tainted);
  }
}

export function clampLimit(limit: unknown): number {
  const n = typeof limit === "number" ? limit : typeof limit === "string" ? Number(limit) : NaN;
  if (!Number.isFinite(n) || n < 1) return SQL_DEFAULT_LIMIT;
  return Math.min(Math.floor(n), SQL_MAX_LIMIT);
}

/** Validate and wrap with a hard LIMIT (one extra row tells us the result was cut). */
export async function validateAssistantSql(
  raw: string,
  scope: SqlValidationScope,
  requestedLimit?: unknown,
): Promise<SqlValidationResult> {
  try {
    const sql = checkText(raw);
    let tree: { stmts?: Array<{ stmt?: Json }> };
    try {
      tree = (await parse(sql)) as typeof tree;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      reject(`SQL inválido: ${message.slice(0, 200)}`);
    }
    const stmts = tree.stmts ?? [];
    if (stmts.length !== 1) reject("Só é permitida uma instrução.");
    const stmt = stmts[0]?.stmt ?? {};
    const keys = Object.keys(stmt);
    if (keys.length !== 1 || keys[0] !== "SelectStmt") reject("Só são permitidas consultas SELECT.");

    const views = new Map<string, ViewColumns>(
      scope.views.map((v) => {
        const enabled = new Set(Object.keys(v.columns));
        const known = new Set([...enabled, ...(v.hiddenColumns ?? []), ...Object.keys(v.sensitive ?? {})]);
        return [v.name, { enabled, known }];
      }),
    );
    const allColumns = new Set<string>();
    for (const cols of views.values()) for (const c of cols.enabled) allColumns.add(c);
    const ctx: Ctx = {
      schema: scope.schema,
      views,
      relationAliases: new Map(),
      cteNames: new Set(),
      aliasNames: new Set(),
      allColumns,
      usedViews: new Set(),
      columnsPass: false,
    };
    collectNames(stmt, ctx);
    walk(stmt, ctx, 0);
    ctx.columnsPass = true;
    walk(stmt, ctx, 0);
    checkNameGlue(stmt, personNameRefs(stmt, scope, ctx.usedViews));

    const limit = clampLimit(requestedLimit);
    const wrapped = `SELECT * FROM (\n${sql}\n) AS resultado LIMIT ${limit + 1}`;
    // Belt and braces: the final text must still be exactly one SELECT.
    const check = (await parse(wrapped)) as { stmts?: Array<{ stmt?: Json }> };
    if (check.stmts?.length !== 1 || !check.stmts[0]?.stmt?.SelectStmt) reject("Consulta inválida.");
    return { ok: true, sql, wrapped, limit, views: [...ctx.usedViews] };
  } catch (error) {
    if (error instanceof Rejected) return { ok: false, reason: error.message };
    throw error;
  }
}
