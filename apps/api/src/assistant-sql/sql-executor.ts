import { Inject, Injectable, Logger } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import type { PoolClient } from "pg";
import { DataSource } from "typeorm";
import type { SqlAccess } from "./sql-catalog";

/** Per-query limits (seconds of work, waiting on locks, result size). */
export const SQL_STATEMENT_TIMEOUT_MS = 5000;
export const SQL_LOCK_TIMEOUT_MS = 1000;
export const SQL_MAX_CELL_CHARS = 500;
export const SQL_MAX_RESULT_BYTES = 256 * 1024;

export type SqlCell = string | number | boolean | null;

export type SqlRunResult = {
  columns: string[];
  rows: Array<Record<string, SqlCell>>;
  /** More rows existed than the limit, or the result hit the size cap. */
  truncated: boolean;
};

/** Raised for a query Postgres refused; `message` is safe to show (never row values). */
export class SqlRunError extends Error {
  constructor(
    message: string,
    readonly code: string | undefined,
  ) {
    super(message);
  }
}

type PgField = { name: string; dataTypeID: number };

const INT_TYPES = new Set([20, 21, 23]); // int8, int2, int4
const FLOAT_TYPES = new Set([700, 701, 1700]); // float4, float8, numeric
const BOOL_TYPE = 16;

/** Every value arrives as text (no time-zone shifts on dates); numbers and booleans are typed here. */
const RAW_TYPES = { getTypeParser: () => (value: string) => value };

function toCell(raw: unknown, typeId: number): SqlCell {
  if (raw === null || raw === undefined) return null;
  const text = String(raw);
  if (typeId === BOOL_TYPE) return text === "t" || text === "true";
  if (INT_TYPES.has(typeId) || FLOAT_TYPES.has(typeId)) {
    const n = Number(text);
    return Number.isFinite(n) && Math.abs(n) <= Number.MAX_SAFE_INTEGER ? n : text;
  }
  return text.length > SQL_MAX_CELL_CHARS ? `${text.slice(0, SQL_MAX_CELL_CHARS)}…` : text;
}

function uniqueNames(fields: PgField[]): string[] {
  const seen = new Map<string, number>();
  return fields.map((f) => {
    const base = f.name || "coluna";
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base}_${n}`;
  });
}

/** pt-PT message for a Postgres error; values from the rows never leak through it. */
export function describePgError(error: unknown): SqlRunError {
  const code = (error as { code?: string })?.code;
  const raw = error instanceof Error ? error.message : "";
  if (code === "57014") return new SqlRunError("A consulta demorou demasiado. Simplifica-a ou filtra mais.", code);
  if (code === "55P03") return new SqlRunError("Os dados estão ocupados. Tenta outra vez.", code);
  if (code === "42501") return new SqlRunError("Sem acesso a esses dados.", code);
  if (code === "25006") return new SqlRunError("Só são permitidas consultas de leitura.", code);
  // Syntax / unknown column / unknown table: the message only names identifiers from the query.
  if (code && (code.startsWith("42") || code === "22P02" || code === "22007" || code === "22008")) {
    const safe = code.startsWith("42") ? raw.slice(0, 200) : "Valor com formato inválido na consulta.";
    return new SqlRunError(`A consulta falhou: ${safe}`, code);
  }
  if (code?.startsWith("22")) return new SqlRunError("A consulta falhou num cálculo ou conversão de valores.", code);
  return new SqlRunError("A consulta falhou.", code);
}

export const SQL_SETUP_FAILED = "SETUP";

const IDENT_RE = /^[a-z_][a-z0-9_]*$/;

/**
 * Runs an already validated query as a read-only Postgres role:
 * BEGIN READ ONLY → SET LOCAL statement/lock timeouts, search_path and ROLE → query →
 * ROLLBACK. Nothing can persist; the connection goes back to the pool clean, and is
 * destroyed instead when anything fails half-way.
 */
@Injectable()
export class AssistantSqlExecutor {
  private readonly logger = new Logger(AssistantSqlExecutor.name);

  constructor(@InjectDataSource() @Inject(DataSource) private readonly dataSource: DataSource) {}

  private async connect(): Promise<PoolClient> {
    const driver = this.dataSource.driver as unknown as { master?: { connect(): Promise<PoolClient> } };
    if (!driver.master) throw new SqlRunError("Base de dados indisponível.", undefined);
    return driver.master.connect();
  }

  async run(wrappedSql: string, access: Pick<SqlAccess, "schema" | "dbRole">, limit: number): Promise<SqlRunResult> {
    if (!IDENT_RE.test(access.schema) || !IDENT_RE.test(access.dbRole)) {
      throw new SqlRunError("Configuração de acesso inválida.", undefined);
    }
    const client = await this.connect();
    let clean = false;
    try {
      try {
        await client.query("BEGIN TRANSACTION READ ONLY");
        await client.query(`SET LOCAL statement_timeout = ${SQL_STATEMENT_TIMEOUT_MS}`);
        await client.query(`SET LOCAL lock_timeout = ${SQL_LOCK_TIMEOUT_MS}`);
        await client.query(`SET LOCAL idle_in_transaction_session_timeout = ${SQL_STATEMENT_TIMEOUT_MS * 2}`);
        await client.query(`SET LOCAL search_path = "${access.schema}"`);
        await client.query(`SET LOCAL ROLE "${access.dbRole}"`);
      } catch (error) {
        this.logger.warn(
          `Assistant SQL setup failed (role ${access.dbRole}): ${error instanceof Error ? error.message : String(error)}`,
        );
        throw new SqlRunError("A consulta de dados não está disponível neste servidor.", SQL_SETUP_FAILED);
      }
      let result: { fields: PgField[]; rows: unknown[][] } | undefined;
      let queryError: unknown;
      try {
        result = (await client.query({ text: wrappedSql, rowMode: "array", types: RAW_TYPES })) as unknown as {
          fields: PgField[];
          rows: unknown[][];
        };
      } catch (error) {
        queryError = error;
      }
      await client.query("ROLLBACK");
      clean = true;
      if (queryError !== undefined || !result) throw describePgError(queryError);
      return this.shape(result, limit);
    } catch (error) {
      if (error instanceof SqlRunError) throw error;
      throw describePgError(error);
    } finally {
      // A connection that failed half-way is destroyed, never reused with a stale role.
      client.release(clean ? undefined : true);
    }
  }

  private shape(result: { fields: PgField[]; rows: unknown[][] }, limit: number): SqlRunResult {
    const fields = result.fields ?? [];
    const columns = uniqueNames(fields);
    let truncated = result.rows.length > limit;
    const rows: Array<Record<string, SqlCell>> = [];
    let bytes = 0;
    for (const raw of result.rows.slice(0, limit)) {
      const row: Record<string, SqlCell> = {};
      fields.forEach((field, i) => {
        row[columns[i]!] = toCell(raw[i], field.dataTypeID);
      });
      bytes += JSON.stringify(row).length;
      if (bytes > SQL_MAX_RESULT_BYTES) {
        truncated = true;
        break;
      }
      rows.push(row);
    }
    return { columns, rows, truncated };
  }
}
