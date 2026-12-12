import { describe, expect, it } from "vitest";
import { ADMIN_SQL_VIEWS, PUBLIC_SQL_VIEWS, SQL_SCHEMAS } from "./sql-catalog";
import {
  ALLOWED_FUNCTIONS,
  NAME_GLUE_REFUSED,
  SQL_DEFAULT_LIMIT,
  SQL_MAX_LENGTH,
  SQL_MAX_LIMIT,
  clampLimit,
  validateAssistantSql,
} from "./sql-validator";

const admin = { schema: SQL_SCHEMAS.admin, views: ADMIN_SQL_VIEWS };
const editor = {
  schema: SQL_SCHEMAS.admin,
  views: ADMIN_SQL_VIEWS.filter((v) => v.area?.startsWith("site.")),
};
const publicScope = { schema: SQL_SCHEMAS.public, views: PUBLIC_SQL_VIEWS };

async function reason(sql: string, scope = admin): Promise<string> {
  const result = await validateAssistantSql(sql, scope);
  if (result.ok) throw new Error(`expected rejection for: ${sql}`);
  return result.reason;
}

describe("validateAssistantSql — accepted queries", () => {
  it.each([
    "SELECT estado, count(*) AS total FROM atletas GROUP BY estado ORDER BY total DESC",
    `WITH falta AS (
       SELECT atleta_id, sum(em_falta_euros) AS total FROM cobrancas
       WHERE estado IN ('PENDING', 'PARTIAL') GROUP BY atleta_id
     )
     SELECT a.nome, f.total FROM falta f JOIN atletas a ON a.id = f.atleta_id ORDER BY f.total DESC LIMIT 10;`,
    "SELECT to_char(date_trunc('month', pago_em), 'YYYY-MM') AS mes, round(sum(valor_euros), 2) AS receita FROM pagamentos WHERE pago_em >= current_date - interval '6 months' GROUP BY 1 ORDER BY 1",
    "SELECT extract(year FROM criado_em)::int AS ano, count(*) FILTER (WHERE estado = 'ACTIVE') AS ativos FROM atletas GROUP BY 1",
    "SELECT m.nome, count(am.atleta_id) AS atletas FROM modalidades m LEFT JOIN atleta_modalidades am ON am.modalidade_id = m.id AND am.fim IS NULL GROUP BY m.nome",
    "SELECT nome, rank() OVER (ORDER BY valor_euros DESC) FROM planos",
    "SELECT nome FROM assistant_admin.atletas",
    "select \"nome\" from \"atletas\" where nome ilike '%silva%'",
    "SELECT coalesce(nullif(numero_socio, ''), '—') AS numero, greatest(1, 2), least(3, 4) FROM atletas",
    "SELECT CASE WHEN em_falta_euros > 0 THEN 'falta' ELSE 'ok' END AS situacao FROM cobrancas",
    "SELECT count(*) FROM atletas a WHERE EXISTS (SELECT 1 FROM cobrancas c WHERE c.atleta_id = a.id)",
    "SELECT nome FROM atletas UNION SELECT nome FROM pessoas",
    "SELECT valor_euros::numeric(10,2) FROM pagamentos",
    "SELECT id, estado FROM cobrancas WHERE estado = ANY('{PENDING,PARTIAL}') AND vencimento BETWEEN '2026-01-01' AND '2026-12-31'",
  ])("accepts %s", async (sql) => {
    const result = await validateAssistantSql(sql, admin);
    expect(result).toMatchObject({ ok: true });
  });

  it("wraps the query with a hard LIMIT one above the limit (to detect cut results)", async () => {
    const result = await validateAssistantSql("SELECT nome FROM atletas LIMIT 100000;", admin);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.sql).toBe("SELECT nome FROM atletas LIMIT 100000");
    expect(result.limit).toBe(SQL_DEFAULT_LIMIT);
    expect(result.wrapped).toBe(`SELECT * FROM (\nSELECT nome FROM atletas LIMIT 100000\n) AS resultado LIMIT ${SQL_DEFAULT_LIMIT + 1}`);
    expect(result.views).toEqual(["atletas"]);
  });

  it("honours a requested limit up to the maximum", async () => {
    const small = await validateAssistantSql("SELECT nome FROM atletas", admin, 5);
    expect(small.ok && small.limit).toBe(5);
    const huge = await validateAssistantSql("SELECT nome FROM atletas", admin, 10_000);
    expect(huge.ok && huge.limit).toBe(SQL_MAX_LIMIT);
  });

  it("lets CTE names and output aliases be used as columns and tables", async () => {
    const result = await validateAssistantSql(
      "WITH t(mes, n) AS (SELECT to_char(pago_em, 'YYYY-MM'), count(*) FROM pagamentos GROUP BY 1) SELECT mes, n FROM t ORDER BY n DESC",
      admin,
    );
    expect(result).toMatchObject({ ok: true, views: ["pagamentos"] });
  });
});

describe("validateAssistantSql — attack patterns", () => {
  it.each([
    ["stacked statements", "SELECT * FROM atletas; DROP TABLE x", /uma instrução/],
    ["stacked after a trailing semicolon", "SELECT 1;; SELECT 2", /uma instrução/],
    ["line comment", "SELECT * FROM atletas -- WHERE 1=0", /Comentários/],
    ["block comment", "SELECT * FROM atletas /* x */", /Comentários/],
    ["dollar quoting", "SELECT $$x$$", /\$/],
    ["parameter placeholder", "SELECT $1", /\$/],
    ["NUL byte", "SELECT 1\0", /inválidos/],
    ["DELETE", "DELETE FROM atletas", /SELECT/],
    ["UPDATE", "UPDATE atletas SET nome = 'x'", /SELECT/],
    ["INSERT", "INSERT INTO atletas (nome) VALUES ('x')", /SELECT/],
    ["DROP", "DROP VIEW atletas", /SELECT/],
    ["TRUNCATE", "TRUNCATE atletas", /SELECT/],
    ["COPY to file", "COPY atletas TO '/tmp/x'", /SELECT/],
    ["SET ROLE", "SET ROLE postgres", /SELECT/],
    ["RESET ROLE", "RESET ROLE", /SELECT/],
    ["transaction control", "COMMIT", /SELECT/],
    ["EXPLAIN ANALYZE", "EXPLAIN ANALYZE SELECT * FROM atletas", /SELECT/],
    ["DO block", "DO 'BEGIN END'", /SELECT/],
    ["CREATE FUNCTION", "CREATE FUNCTION f() RETURNS int AS 'select 1' LANGUAGE sql", /SELECT/],
    ["SELECT INTO creates a table", "SELECT * INTO novo FROM atletas", /SELECT INTO/],
    ["row locks", "SELECT * FROM atletas FOR UPDATE", /FOR UPDATE/],
    ["VALUES", "VALUES (1)", /VALUES/],
    ["recursive CTE (runaway loop)", "WITH RECURSIVE r AS (SELECT 1 AS n UNION ALL SELECT n + 1 FROM r) SELECT * FROM r", /RECURSIVE/],
    ["real table in public", "SELECT * FROM public.\"Member\"", /vistas indicadas/],
    ["unqualified real table", "SELECT * FROM \"Member\"", /não existe/],
    ["system catalog qualified", "SELECT * FROM pg_catalog.pg_authid", /vistas indicadas/],
    ["system catalog unqualified", "SELECT usename FROM pg_user", /pg_user/],
    ["pg_shadow via subquery", "SELECT * FROM atletas WHERE nome IN (SELECT passwd FROM pg_shadow)", /pg_shadow/],
    ["information_schema", "SELECT * FROM information_schema.tables", /vistas indicadas/],
    ["other assistant schema", "SELECT * FROM assistant_public.modalidades", /vistas indicadas/],
    ["other database", "SELECT * FROM outra.assistant_admin.atletas", /outra base de dados/],
    ["CTE named like a catalog", "SELECT * FROM (WITH pg_x AS (SELECT 1) SELECT 1) s", /pg_x/],
    ["hidden column (NIF)", "SELECT nif FROM atletas", /coluna nif/],
    ["hidden column (email)", "SELECT a.email FROM atletas a", /coluna email/],
    ["hidden column (notes)", "SELECT notes FROM cobrancas", /coluna notes/],
    ["three-part column", "SELECT public.atletas.nome FROM atletas", /coluna inválida/],
    ["sleep (DoS)", "SELECT pg_sleep(10)", /pg_sleep/],
    ["set_config", "SELECT set_config('role', 'vh', true)", /set_config/],
    ["current_setting", "SELECT current_setting('is_superuser')", /current_setting/],
    ["read files", "SELECT pg_read_file('/etc/passwd')", /pg_read_file/],
    ["large objects", "SELECT lo_import('/etc/passwd')", /lo_import/],
    ["dblink", "SELECT * FROM atletas WHERE dblink_connect('x') = 'ok'", /dblink_connect/],
    ["query_to_xml", "SELECT query_to_xml('select * from \"Member\"', true, true, '')", /query_to_xml/],
    ["schema-qualified function", "SELECT public.f()", /esquema/],
    ["pg_catalog-qualified forbidden function", "SELECT pg_catalog.pg_sleep(1)", /pg_sleep/],
    ["generate_series in FROM (DoS)", "SELECT * FROM generate_series(1, 1000000000)", /RangeFunction/],
    ["regclass cast", "SELECT 'atletas'::regclass", /regclass/],
    ["oid cast", "SELECT 1::oid", /oid/],
    ["cast that cuts a name", "SELECT nome::varchar(3) FROM atletas", /tamanho/],
    ["substring of a name", "SELECT substring(nome FROM 1 FOR 3) FROM atletas", /substring/],
    ["split_part of a name", "SELECT split_part(nome, ' ', 1) FROM atletas", /split_part/],
    ["left of a name", "SELECT left(nome, 2) FROM atletas", /left/],
    ["regex operator (ReDoS)", "SELECT nome FROM atletas WHERE nome ~ '(a+)+b'", /operador ~/],
    ["SIMILAR TO", "SELECT nome FROM atletas WHERE nome SIMILAR TO 'a%'", /operador/],
    ["OPERATOR() syntax", "SELECT nome OPERATOR(pg_catalog.||) 'x' FROM atletas", /operador/],
    ["current_user", "SELECT current_user", /função de sistema/],
    ["session_user", "SELECT session_user", /função de sistema/],
    ["ROW constructor", "SELECT ROW(1, 2)", /RowExpr/],
    ["ARRAY constructor", "SELECT ARRAY[1]", /A_ArrayExpr/],
    ["COLLATE", "SELECT nome COLLATE \"C\" FROM atletas", /CollateClause/],
    ["subscript", "SELECT (ARRAY[nome])[1] FROM atletas", /A_ArrayExpr|A_Indirection/],
    ["empty", "   ", /Falta/],
    ["syntax error", "SELEC nome FROM atletas", /SQL inválido/],
  ])("rejects %s", async (_label, sql, expected) => {
    expect(await reason(sql)).toMatch(expected);
  });

  it("rejects queries over the maximum length", async () => {
    const sql = `SELECT nome FROM atletas WHERE nome = '${"a".repeat(SQL_MAX_LENGTH)}'`;
    expect(await reason(sql)).toMatch(/demasiado longa/);
  });

  it("rejects absurdly deep expressions", async () => {
    const sql = `SELECT ${"abs(".repeat(80)}1${")".repeat(80)}`;
    const result = await validateAssistantSql(sql, admin);
    expect(result.ok).toBe(false);
  });

  it("rejects a missing or non-string query", async () => {
    expect(await reason(undefined as unknown as string)).toMatch(/Falta/);
  });
});

describe("validateAssistantSql — scopes", () => {
  it("the content-only scope cannot reach money or athletes", async () => {
    expect(await reason("SELECT sum(valor_euros) FROM pagamentos", editor)).toMatch(/pagamentos não existe/);
    expect(await reason("SELECT * FROM cobrancas", editor)).toMatch(/cobrancas/);
    expect(await reason("SELECT nome FROM atletas", editor)).toMatch(/atletas/);
    expect(await reason("SELECT nome FROM inscricoes", editor)).toMatch(/inscricoes/);
    await expect(validateAssistantSql("SELECT titulo FROM eventos", editor)).resolves.toMatchObject({ ok: true });
  });

  it("the public scope only reaches its own schema and published content views", async () => {
    await expect(validateAssistantSql("SELECT nome FROM pessoas", publicScope)).resolves.toMatchObject({ ok: true });
    await expect(validateAssistantSql("SELECT dia, inicio FROM assistant_public.horarios", publicScope)).resolves.toMatchObject({
      ok: true,
    });
    expect(await reason("SELECT * FROM assistant_admin.atletas", publicScope)).toMatch(/vistas indicadas/);
    expect(await reason("SELECT * FROM cobrancas", publicScope)).toMatch(/cobrancas/);
    expect(await reason("SELECT publicada FROM pessoas", publicScope)).toMatch(/coluna publicada/);
  });
});

describe("validateAssistantSql — columns switched on per scope", () => {
  const atletas = ADMIN_SQL_VIEWS.find((v) => v.name === "atletas")!;
  const modalidades = ADMIN_SQL_VIEWS.find((v) => v.name === "modalidades")!;
  // Allowlist where «nome» is off in atletas but on in modalidades, and NIF was turned on.
  const scoped = {
    schema: SQL_SCHEMAS.admin,
    views: [
      {
        ...atletas,
        columns: { id: "id", estado: "estado", nif: "NIF" },
        hiddenColumns: ["nome", "numero_socio"],
      },
      modalidades,
    ],
  };

  it("never allows * (it would also return columns switched off)", async () => {
    expect(await reason("SELECT * FROM modalidades")).toMatch(/\* não é permitido/);
    expect(await reason("SELECT m.* FROM modalidades m")).toMatch(/\* não é permitido/);
    await expect(validateAssistantSql("SELECT count(*) FROM modalidades", admin)).resolves.toMatchObject({ ok: true });
  });

  it("sensitive columns are off by default, even in the ceiling", async () => {
    expect(await reason("SELECT nif FROM atletas_identificacao")).toMatch(
      /nif não está disponível em atletas_identificacao/,
    );
    expect(await reason("SELECT email FROM inscricoes_contactos")).toMatch(
      /email não está disponível em inscricoes_contactos/,
    );
  });

  it("the base views no longer have the sensitive columns at all", async () => {
    expect(await reason("SELECT nif FROM atletas")).toMatch(/nif não existe/);
    expect(await reason("SELECT email FROM inscricoes")).toMatch(/email não existe/);
  });

  it("allows a sensitive column once the scope switched it on", async () => {
    await expect(validateAssistantSql("SELECT id, nif FROM atletas", scoped)).resolves.toMatchObject({ ok: true });
  });

  it("refuses a switched-off column, qualified or not, even when another view has a column with that name", async () => {
    expect(await reason("SELECT nome FROM atletas", scoped)).toMatch(/nome não está disponível em atletas/);
    expect(await reason("SELECT a.nome FROM atletas a", scoped)).toMatch(/nome não está disponível em atletas/);
    expect(await reason("SELECT nome FROM atletas a JOIN modalidades m ON true", scoped)).toMatch(/não está disponível/);
    expect(
      await reason("SELECT x FROM (SELECT a.nome AS x FROM atletas a) s", scoped),
    ).toMatch(/nome não está disponível/);
    await expect(validateAssistantSql("SELECT m.nome FROM modalidades m", scoped)).resolves.toMatchObject({ ok: true });
  });

  it("refuses whole-row references (they carry every column)", async () => {
    expect(await reason("SELECT a FROM atletas a", scoped)).toMatch(/linha inteira/);
    expect(await reason("SELECT atletas FROM atletas", scoped)).toMatch(/linha inteira/);
  });
});

describe("function allowlist and limits", () => {
  it("never allows functions that touch settings, files, sleep or other sessions", () => {
    for (const name of ["set_config", "current_setting", "pg_sleep", "pg_read_file", "lo_import", "dblink", "pg_terminate_backend", "query_to_xml", "txid_current"]) {
      expect(ALLOWED_FUNCTIONS.has(name)).toBe(false);
    }
  });

  it("clamps the limit to 1..max with a default", () => {
    expect(clampLimit(undefined)).toBe(SQL_DEFAULT_LIMIT);
    expect(clampLimit(0)).toBe(SQL_DEFAULT_LIMIT);
    expect(clampLimit("abc")).toBe(SQL_DEFAULT_LIMIT);
    expect(clampLimit("20")).toBe(20);
    expect(clampLimit(12.7)).toBe(12);
    expect(clampLimit(9999)).toBe(SQL_MAX_LIMIT);
  });
});

describe("validateAssistantSql — person names stay whole cells", () => {
  it.each([
    "SELECT string_agg(nome, '') AS t FROM atletas",
    "SELECT concat(nome, 'x') AS t FROM atletas",
    "SELECT concat_ws('', 'x', nome) AS t FROM atletas",
    "SELECT nome || 'x' AS t FROM atletas",
    "SELECT 'x' || a.nome AS t FROM atletas a",
    "SELECT string_agg(nome, ',') FROM utilizadores",
    "SELECT string_agg(nome, ',') FROM inscricoes",
    "SELECT string_agg(nome, ',') FROM pessoas",
    // Renamed first, glued later: the alias still carries the name.
    "WITH x AS (SELECT nome AS n FROM atletas) SELECT string_agg(n, '') FROM x",
    "WITH x(n) AS (SELECT nome FROM atletas) SELECT concat(n, 'x') FROM x",
    "SELECT string_agg(s.n, '') FROM (SELECT nome AS n FROM atletas) s",
    "SELECT string_agg(s.k, '') FROM (SELECT nome FROM atletas) AS s(k)",
    "WITH x AS (SELECT nome::text FROM atletas) SELECT string_agg(nome, '') FROM x",
    "WITH a AS (SELECT nome AS n FROM atletas), b AS (SELECT lower(n) AS m FROM a) SELECT string_agg(m, '') FROM b",
  ])("refuses gluing names: %s", async (sql) => {
    expect(await reason(sql)).toBe(NAME_GLUE_REFUSED);
  });

  it("refuses gluing the guardian's name once it is switched on, and unnamed outputs of a name", async () => {
    const withGuardian = {
      ...admin,
      views: ADMIN_SQL_VIEWS.map((v) =>
        v.name === "atletas_contactos" ? { ...v, columns: { ...v.columns, ...v.sensitive } } : v,
      ),
    };
    expect(await reason("SELECT string_agg(enc_educacao_nome, ',') FROM atletas_contactos", withGuardian)).toBe(
      NAME_GLUE_REFUSED,
    );
    // Postgres would call the column «upper»: refused either way, never run.
    expect((await validateAssistantSql("WITH x AS (SELECT upper(nome) FROM atletas) SELECT string_agg(upper, '') FROM x", admin)).ok).toBe(false);
  });

  it("allows gluing columns that are not person names", async () => {
    for (const sql of [
      "SELECT string_agg(nome, ', ') FROM modalidades",
      "SELECT concat(estado, '-', numero_socio) FROM atletas",
      "SELECT nome, concat(estado, 'x') AS e FROM atletas",
    ]) {
      expect((await validateAssistantSql(sql, admin)).ok, sql).toBe(true);
    }
  });

  it("trim functions take one argument only", async () => {
    expect((await validateAssistantSql("SELECT btrim(nome), ltrim(nome), rtrim(nome), trim(nome) FROM atletas", admin)).ok).toBe(true);
    for (const sql of [
      "SELECT btrim(nome, 'A') FROM atletas",
      "SELECT ltrim(nome, 'Ana ') FROM atletas",
      "SELECT rtrim(nome, 'a') FROM atletas",
      "SELECT trim(both 'A' from nome) FROM atletas",
      "SELECT trim(leading 'A' from nome) FROM atletas",
    ]) {
      expect(await reason(sql), sql).toMatch(/só aceita um argumento/);
    }
  });
});
