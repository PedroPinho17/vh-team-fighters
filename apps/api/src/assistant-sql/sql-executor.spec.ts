import { describe, expect, it, vi } from "vitest";
import {
  AssistantSqlExecutor,
  SQL_MAX_CELL_CHARS,
  SQL_SETUP_FAILED,
  SqlRunError,
  describePgError,
} from "./sql-executor";

const ACCESS = { schema: "assistant_admin", dbRole: "vh_assistant_admin" } as const;

function pgError(code: string, message = "boom") {
  return Object.assign(new Error(message), { code });
}

function build(onQuery: (text: string) => unknown) {
  const calls: string[] = [];
  const client = {
    query: vi.fn(async (q: string | { text: string }) => {
      const text = typeof q === "string" ? q : q.text;
      calls.push(text);
      return onQuery(text);
    }),
    release: vi.fn(),
  };
  const dataSource = { driver: { master: { connect: vi.fn().mockResolvedValue(client) } } };
  return { executor: new AssistantSqlExecutor(dataSource as never), client, calls };
}

const RESULT = {
  fields: [
    { name: "nome", dataTypeID: 25 },
    { name: "total", dataTypeID: 20 },
    { name: "media", dataTypeID: 1700 },
    { name: "ativo", dataTypeID: 16 },
    { name: "total", dataTypeID: 23 },
  ],
  rows: [
    ["Ana", "3", "12.50", "t", "1"],
    [null, "99999999999999999999", "x".repeat(10), "f", null],
    ["Rui", "2", "1", "t", "0"],
  ],
};

describe("AssistantSqlExecutor.run", () => {
  it("runs in a read-only transaction as the scope role, then rolls back and releases clean", async () => {
    const { executor, client, calls } = build((text) => (text.startsWith("SELECT") ? RESULT : {}));
    const result = await executor.run("SELECT 1", ACCESS, 2);
    expect(calls).toEqual([
      "BEGIN TRANSACTION READ ONLY",
      "SET LOCAL statement_timeout = 5000",
      "SET LOCAL lock_timeout = 1000",
      "SET LOCAL idle_in_transaction_session_timeout = 10000",
      'SET LOCAL search_path = "assistant_admin"',
      'SET LOCAL ROLE "vh_assistant_admin"',
      "SELECT 1",
      "ROLLBACK",
    ]);
    expect(client.query.mock.calls[6]![0]).toMatchObject({ rowMode: "array" });
    expect(client.release).toHaveBeenCalledWith(undefined);
    expect(result.columns).toEqual(["nome", "total", "media", "ativo", "total_2"]);
    expect(result.rows[0]).toEqual({ nome: "Ana", total: 3, media: 12.5, ativo: true, total_2: 1 });
    expect(result.rows[1]).toEqual({ nome: null, total: "99999999999999999999", media: "xxxxxxxxxx", ativo: false, total_2: null });
    expect(result.truncated).toBe(true);
  });

  it("caps long text cells and the total result size", async () => {
    const big = { fields: [{ name: "t", dataTypeID: 25 }], rows: Array.from({ length: 800 }, () => ["y".repeat(2000)]) };
    const { executor } = build((text) => (text.startsWith("SELECT") ? big : {}));
    const result = await executor.run("SELECT t", ACCESS, 800);
    expect(String(result.rows[0]!.t)).toHaveLength(SQL_MAX_CELL_CHARS + 1);
    expect(result.rows.length).toBeLessThan(800);
    expect(result.truncated).toBe(true);
  });

  it("handles an empty result without fields", async () => {
    const { executor } = build((text) => (text.startsWith("SELECT") ? { rows: [] } : {}));
    await expect(executor.run("SELECT 1", ACCESS, 10)).resolves.toEqual({ columns: [], rows: [], truncated: false });
  });

  it("refuses unsafe identifiers before touching the database", async () => {
    const { executor, client } = build(() => ({}));
    await expect(executor.run("SELECT 1", { schema: 'x"; drop', dbRole: "r" } as never, 1)).rejects.toBeInstanceOf(SqlRunError);
    await expect(executor.run("SELECT 1", { schema: "s", dbRole: "Role" } as never, 1)).rejects.toBeInstanceOf(SqlRunError);
    expect(client.query).not.toHaveBeenCalled();
  });

  it("reports a setup failure (missing role) and destroys the connection", async () => {
    const { executor, client } = build((text) => {
      if (text.startsWith("SET LOCAL ROLE")) throw pgError("22023", 'role "vh_assistant_admin" does not exist');
      return {};
    });
    const error = await executor.run("SELECT 1", ACCESS, 1).catch((e) => e);
    expect(error).toBeInstanceOf(SqlRunError);
    expect(error.code).toBe(SQL_SETUP_FAILED);
    expect(client.release).toHaveBeenCalledWith(true);
  });

  it("turns a query error into a safe message after rolling back", async () => {
    const { executor, client, calls } = build((text) => {
      if (text.startsWith("SELECT")) throw pgError("57014", "canceling statement due to statement timeout");
      return {};
    });
    await expect(executor.run("SELECT pg_sleep(9)", ACCESS, 1)).rejects.toThrow("demorou demasiado");
    expect(calls.at(-1)).toBe("ROLLBACK");
    expect(client.release).toHaveBeenCalledWith(undefined);
  });

  it("destroys the connection when the rollback itself fails", async () => {
    const { executor, client } = build((text) => {
      if (text === "ROLLBACK") throw pgError("08006", "connection lost");
      return RESULT;
    });
    await expect(executor.run("SELECT 1", ACCESS, 1)).rejects.toThrow("A consulta falhou.");
    expect(client.release).toHaveBeenCalledWith(true);
  });

  it("fails cleanly without a connection pool", async () => {
    const executor = new AssistantSqlExecutor({ driver: {} } as never);
    await expect(executor.run("SELECT 1", ACCESS, 1)).rejects.toThrow("Base de dados indisponível.");
  });
});

describe("describePgError", () => {
  it.each([
    ["57014", "demorou demasiado"],
    ["55P03", "ocupados"],
    ["42501", "Sem acesso a esses dados."],
    ["25006", "leitura"],
    ["42703", 'A consulta falhou: column "x" does not exist'],
    ["22P02", "formato inválido"],
    ["22012", "cálculo ou conversão"],
    ["XX000", "A consulta falhou."],
  ])("%s → %s", (code, text) => {
    const message = code === "42703" ? 'column "x" does not exist' : "valor secreto 'Ana Silva'";
    const error = describePgError(pgError(code, message));
    expect(error.message).toContain(text);
    expect(error.message).not.toContain("Ana Silva");
    expect(error.code).toBe(code);
  });

  it("copes with values that are not errors", () => {
    expect(describePgError("x").message).toBe("A consulta falhou.");
    expect(describePgError(undefined).code).toBeUndefined();
  });
});
