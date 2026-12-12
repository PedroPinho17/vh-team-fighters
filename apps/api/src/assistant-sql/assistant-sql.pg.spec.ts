import "reflect-metadata";
import { config as loadEnv } from "dotenv";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { DataSource } from "typeorm";
import {
  ASSISTANT_EDITOR_VIEWS,
  ASSISTANT_PII_ROLE,
  ASSISTANT_PII_VIEWS,
  ASSISTANT_SENSITIVE_COLUMNS,
  ASSISTANT_SENSITIVE_COLUMNS_CURRENT,
  AssistantSqlScopeView,
  createTypeOrmOptions,
} from "@vh/database";
import { AdminAssistantService } from "../admin-assistant/admin-assistant.service";
import { KnownNames, NamePseudonymizer } from "../admin-assistant/pseudonyms";
import { AssistantSqlService } from "./assistant-sql.service";
import { ADMIN_SQL_VIEWS, PUBLIC_SQL_VIEWS, adminSqlAccess, SQL_DB_ROLES, SQL_SCHEMAS } from "./sql-catalog";
import { ceilingColumns } from "./sql-allowlist";
import { AssistantSqlAllowlistService } from "./sql-allowlist.service";
import { AssistantSqlExecutor, SqlRunError } from "./sql-executor";

for (const path of [
  resolve(process.cwd(), "../.env"),
  resolve(process.cwd(), "../database/.env"),
  resolve(process.cwd(), ".env"),
]) {
  if (existsSync(path)) loadEnv({ path });
}

const SOURCE_URL = process.env.DATABASE_URL ?? "";
const TEST_DB = "vh_assistant_sql_test";

function rewriteDatabase(url: string, dbName: string): string {
  const withDb = url.replace(/\/([^/?]+)(\?|$)/, `/${dbName}$2`);
  return withDb.replace(/@(localhost|::1)(?=[:/])/i, "@127.0.0.1");
}

async function canReachPostgres(): Promise<boolean> {
  if (!SOURCE_URL) return false;
  const probe = new DataSource({ type: "postgres", url: rewriteDatabase(SOURCE_URL, "postgres"), logging: false });
  try {
    await probe.initialize();
    await probe.destroy();
    return true;
  } catch {
    return false;
  }
}

const ADMIN = { schema: SQL_SCHEMAS.admin, dbRole: SQL_DB_ROLES.admin };
const ADMIN_PII = { schema: SQL_SCHEMAS.admin, dbRole: SQL_DB_ROLES.adminPii };
const EDITOR = { schema: SQL_SCHEMAS.admin, dbRole: SQL_DB_ROLES.editor };
const PUBLIC = { schema: SQL_SCHEMAS.public, dbRole: SQL_DB_ROLES.public };

/** Text-to-SQL on a fresh database: views, roles, read-only runs and the switched-on columns. */
describe("Assistant SQL against Postgres", () => {
  let admin: DataSource;
  let ds: DataSource;
  let executor: AssistantSqlExecutor;
  let available = false;

  beforeAll(async () => {
    available = await canReachPostgres();
    if (!available) {
      if (process.env.CI || SOURCE_URL) {
        throw new Error(
          "Postgres inacessível: os testes das consultas do assistente não podem ser ignorados quando DATABASE_URL ou CI estão definidos.",
        );
      }
      return;
    }
    admin = new DataSource({ type: "postgres", url: rewriteDatabase(SOURCE_URL, "postgres"), logging: false });
    await admin.initialize();
    await admin.query(`DROP DATABASE IF EXISTS "${TEST_DB}" WITH (FORCE)`);
    await admin.query(`CREATE DATABASE "${TEST_DB}"`);
    ds = new DataSource(
      createTypeOrmOptions({ url: rewriteDatabase(SOURCE_URL, TEST_DB), logging: false, migrationsRun: false }) as never,
    );
    await ds.initialize();
    await ds.runMigrations({ transaction: "each" });
    await ds.query(`INSERT INTO "Member" ("id","fullName","nif","status","isAthlete") VALUES ('m1','Ana Silva','123456789','ACTIVE',true)`);
    await ds.query(
      `INSERT INTO "Post" ("id","title","slug","body","published") VALUES ('p1','Aberto','aberto','x',true), ('p2','Rascunho','rascunho','x',false)`,
    );
    executor = new AssistantSqlExecutor(ds);
  }, 180_000);

  afterAll(async () => {
    if (!available) return;
    await ds?.destroy();
    await admin.query(`DROP DATABASE IF EXISTS "${TEST_DB}" WITH (FORCE)`);
    await admin.destroy();
  }, 60_000);

  it("the views have exactly the catalog columns (normal and sensitive)", async () => {
    if (!available) return;
    const rows = (await ds.query(
      `SELECT table_schema AS s, table_name AS t, column_name AS c FROM information_schema.columns
       WHERE table_schema IN ('assistant_admin','assistant_public')`,
    )) as Array<{ s: string; t: string; c: string }>;
    const actual = (schema: string, view: string) =>
      rows.filter((r) => r.s === schema && r.t === view).map((r) => r.c).sort();
    for (const view of ADMIN_SQL_VIEWS) {
      expect(actual("assistant_admin", view.name), view.name).toEqual(Object.keys(ceilingColumns(view)).sort());
    }
    for (const view of PUBLIC_SQL_VIEWS) {
      expect(actual("assistant_public", view.name), view.name).toEqual(Object.keys(view.columns).sort());
    }
  });

  it("the defaults switch on every non-sensitive column of each scope's ceiling and nothing sensitive", async () => {
    if (!available) return;
    const seeded = (await ds.query(`SELECT * FROM "AssistantSqlScopeView"`)) as Array<{
      scope: string;
      viewName: string;
      enabled: boolean;
      columns: string[];
    }>;
    for (const row of seeded) {
      expect(row.enabled).toBe(true);
      const sensitive = [...(ASSISTANT_SENSITIVE_COLUMNS[row.viewName] ?? []), ...(ASSISTANT_SENSITIVE_COLUMNS_CURRENT[row.viewName] ?? [])];
      for (const column of sensitive) {
        expect(row.columns, `${row.scope}.${row.viewName}`).not.toContain(column);
      }
    }
    const views = (scope: string) => seeded.filter((r) => r.scope === scope).map((r) => r.viewName).sort();
    // Personal data views start with no row: nothing sensitive was switched on in a fresh database.
    expect(views("ADMIN")).toEqual(ADMIN_SQL_VIEWS.filter((v) => !v.personalData).map((v) => v.name).sort());
    expect(views("EDITOR")).toEqual([...ASSISTANT_EDITOR_VIEWS].sort());
    expect(views("public")).toEqual(PUBLIC_SQL_VIEWS.map((v) => v.name).sort());
    const atletas = seeded.find((r) => r.scope === "SUPER_ADMIN" && r.viewName === "atletas")!;
    expect(atletas.columns).toContain("nome");
  });

  it("the roles cannot read the real tables, only their views", async () => {
    if (!available) return;
    await expect(executor.run(`SELECT "nif" FROM public."Member"`, ADMIN, 10)).rejects.toThrow("Sem acesso a esses dados.");
    await expect(executor.run(`SELECT count(*) FROM cobrancas`, EDITOR, 10)).rejects.toThrow("Sem acesso a esses dados.");
    await expect(executor.run(`SELECT count(*) FROM assistant_admin.atletas`, PUBLIC, 10)).rejects.toThrow(SqlRunError);
    await expect(executor.run(`SELECT titulo FROM eventos`, EDITOR, 10)).resolves.toMatchObject({ rows: [] });
    const result = await executor.run(`SELECT nome FROM atletas`, ADMIN, 10);
    expect(result.rows).toEqual([{ nome: "Ana Silva" }]);
  });

  it("sensitive columns are not in the normal views and only the personal data role reads their views", async () => {
    if (!available) return;
    // The normal admin role: the column does not exist and the personal data view is denied.
    await expect(executor.run(`SELECT nif FROM atletas`, ADMIN, 10)).rejects.toBeInstanceOf(SqlRunError);
    await expect(executor.run(`SELECT nif FROM atletas_identificacao`, ADMIN, 10)).rejects.toThrow("Sem acesso a esses dados.");
    await expect(executor.run(`SELECT nif FROM atletas_identificacao`, EDITOR, 10)).rejects.toThrow("Sem acesso a esses dados.");
    await expect(executor.run(`SELECT nif FROM assistant_admin.atletas_identificacao`, PUBLIC, 10)).rejects.toThrow(SqlRunError);

    // The personal data role joins them back by id, and still cannot read the real tables.
    const joined = await executor.run(
      `SELECT a.nome, i.nif FROM atletas a JOIN atletas_identificacao i ON i.id = a.id`,
      ADMIN_PII,
      10,
    );
    expect(joined.rows).toEqual([{ nome: "Ana Silva", nif: "123456789" }]);
    await expect(executor.run(`SELECT "nif" FROM public."Member"`, ADMIN_PII, 10)).rejects.toThrow("Sem acesso a esses dados.");

    // Privilege matrix: of the assistant roles, only the personal data role can read these views.
    const roles = [SQL_DB_ROLES.admin, SQL_DB_ROLES.editor, SQL_DB_ROLES.public, ASSISTANT_PII_ROLE];
    for (const view of Object.keys(ASSISTANT_PII_VIEWS)) {
      for (const role of roles) {
        const [{ ok }] = (await ds.query(`SELECT has_table_privilege($1, $2, 'SELECT') AS ok`, [
          role,
          `assistant_admin.${view}`,
        ])) as Array<{ ok: boolean }>;
        expect(ok, `${role} → ${view}`).toBe(role === ASSISTANT_PII_ROLE);
      }
    }
    const [{ pub }] = (await ds.query(
      `SELECT has_table_privilege('public', 'assistant_admin.atletas_identificacao', 'SELECT') AS pub`,
    )) as Array<{ pub: boolean }>;
    expect(pub).toBe(false);
  });

  it("public views only show what the public site shows", async () => {
    if (!available) return;
    const result = await executor.run(`SELECT titulo FROM noticias ORDER BY titulo`, PUBLIC, 10);
    expect(result.rows).toEqual([{ titulo: "Aberto" }]);
    const all = await executor.run(`SELECT titulo FROM noticias ORDER BY titulo`, ADMIN, 10);
    expect(all.rows).toHaveLength(2);
  });

  it("nothing can be written, even bypassing the validator", async () => {
    if (!available) return;
    await expect(
      executor.run(`WITH d AS (DELETE FROM public."Post" RETURNING id) SELECT id FROM d`, ADMIN, 10),
    ).rejects.toBeInstanceOf(SqlRunError);
    // set_config is refused by the validator; even if it ran, the change dies with the ROLLBACK.
    await executor.run(`SELECT set_config('role', 'none', false)`, ADMIN, 10).catch(() => undefined);
    await expect(executor.run(`SELECT "nif" FROM public."Member"`, ADMIN, 10)).rejects.toThrow("Sem acesso a esses dados.");
    const [{ n }] = (await ds.query(`SELECT count(*)::int AS n FROM "Post"`)) as Array<{ n: number }>;
    expect(n).toBe(2);
    // The pool connection is back to the normal user afterwards.
    const [{ who }] = (await ds.query(`SELECT current_user AS who`)) as Array<{ who: string }>;
    expect(who).not.toMatch(/^vh_assistant_/);
  });

  it("a slow query is stopped by the time limit", async () => {
    if (!available) return;
    const started = Date.now();
    await expect(executor.run(`SELECT pg_sleep(8)`, ADMIN, 1)).rejects.toThrow("demorou demasiado");
    expect(Date.now() - started).toBeLessThan(7500);
  }, 20_000);

  it("end to end: only switched-on columns run, and a sensitive column needs the SUPER_ADMIN switch", async () => {
    if (!available) return;
    const audit = { record: vi.fn() };
    const allowlist = new AssistantSqlAllowlistService(ds.getRepository(AssistantSqlScopeView), audit as never);
    const modules = { listPublicEnabledMap: vi.fn().mockResolvedValue({ payments: true }) };
    const service = new AssistantSqlService(executor, modules as never, ds, allowlist);
    const names = new NamePseudonymizer();
    const known = new KnownNames(["Ana Silva"]);

    let access = (await service.accessForRole("ADMIN"))!;
    const ok = await service.execute({ sql: "SELECT nome, estado FROM atletas", titulo: "Atletas" }, access, names, known);
    expect(ok.table?.rows).toEqual([{ nome: "Ana Silva", estado: "ACTIVE" }]);
    expect(JSON.stringify(ok.forLlm)).not.toContain("Ana Silva");

    expect(ok.audit).not.toHaveProperty("personalData");

    for (const sql of ["SELECT nif FROM atletas", "SELECT nif FROM atletas_identificacao"]) {
      const refused = await service.execute({ sql }, access, names, known);
      expect(refused.audit.ok, sql).toBe(false);
    }
    expect(access.views.map((v) => v.name)).not.toContain("atletas_identificacao");

    const current = (await allowlist.rows("ADMIN")).map((r) => ({ name: r.viewName, enabled: r.enabled, columns: [...r.columns] }));
    const next = [...current, { name: "atletas_identificacao", enabled: true, columns: ["nif"] }];
    await expect(allowlist.save("ADMIN", next, { id: "sa", role: "SUPER_ADMIN" }, false)).rejects.toThrow();
    await allowlist.save("ADMIN", next, { id: "sa", role: "SUPER_ADMIN" }, true);
    expect(audit.record).toHaveBeenCalledTimes(1);

    access = (await service.accessForRole("ADMIN"))!;
    const allowed = await service.execute(
      { sql: "SELECT i.nif FROM atletas a JOIN atletas_identificacao i ON i.id = a.id" },
      access,
      names,
      known,
    );
    expect(allowed.table?.rows).toEqual([{ nif: "123456789" }]);
    expect(allowed.audit).toMatchObject({ ok: true, personalData: true });
    // The other columns of that view stay off.
    const stillOff = await service.execute({ sql: "SELECT cartao_cidadao FROM atletas_identificacao" }, access, names, known);
    expect(stillOff.audit.ok).toBe(false);

    const offAll = current.map((v) => ({ ...v, enabled: false }));
    await allowlist.save("ADMIN", offAll, { id: "sa", role: "SUPER_ADMIN" }, false);
    expect(await service.accessForRole("ADMIN")).toBeNull();
  });

  it("leak test: no real name reaches the model, whatever the question or the SQL", async () => {
    if (!available) return;
    await ds.query(`UPDATE "Member" SET "guardianName" = 'Carla Mendes' WHERE "id" = 'm1'`);
    await ds.query(
      `INSERT INTO "user" ("id","name","email","role") VALUES ('u-leak','Bruno Teixeira','bruno@example.test','ADMIN')
       ON CONFLICT DO NOTHING`,
    );
    const audit = { record: vi.fn() };
    const allowlist = new AssistantSqlAllowlistService(ds.getRepository(AssistantSqlScopeView), audit as never);
    const actor = { id: "sa", role: "SUPER_ADMIN" };
    const before = (await allowlist.rows("SUPER_ADMIN")).map((r) => ({ name: r.viewName, enabled: r.enabled, columns: [...r.columns] }));
    await allowlist.save(
      "SUPER_ADMIN",
      [
        { name: "atletas", enabled: true, columns: ["id", "nome", "estado"] },
        { name: "atletas_contactos", enabled: true, columns: ["enc_educacao_nome"] },
        { name: "utilizadores", enabled: true, columns: ["nome"] },
      ],
      actor,
      true,
    );
    const modules = { listPublicEnabledMap: vi.fn().mockResolvedValue({ payments: true, membership: true, enrollments: true }) };
    const sqlService = new AssistantSqlService(executor, modules as never, ds, allowlist);
    const llm = { assertConfigured: vi.fn(), chatWithTools: vi.fn() };
    const assistant = new AdminAssistantService(
      llm as never,
      { listToolDefinitions: vi.fn().mockResolvedValue([]), execute: vi.fn() } as never,
      audit as never,
      { client: null } as never,
      sqlService,
      { hasDocuments: vi.fn().mockResolvedValue(false), search: vi.fn() } as never,
    );
    assistant.onModuleInit();

    // Each bypass of the audit, plus the plain cases; each runs as the model's SQL.
    const bypasses = [
      "SELECT nome FROM atletas",
      "SELECT string_agg(nome, '') AS t FROM atletas",
      "SELECT concat(nome, 'x') AS t FROM atletas",
      "SELECT nome || 'x' AS t FROM atletas",
      "WITH x AS (SELECT nome AS n FROM atletas) SELECT string_agg(n, '') AS t FROM x",
      "SELECT btrim(nome, 'A') AS t FROM atletas",
      "SELECT upper(nome) AS t, lower(nome) AS u, initcap(lower(nome)) AS v FROM atletas",
      "SELECT enc_educacao_nome FROM atletas_contactos",
      "SELECT upper(enc_educacao_nome) AS t FROM atletas_contactos",
      "SELECT nome FROM utilizadores",
      "SELECT min(nome) AS t FROM utilizadores",
      // Aliases the model got from the question are put back in the SQL: never in what returns.
      "SELECT estado, nome FROM atletas WHERE nome = 'Atleta #1'",
      `SELECT 1 AS "Atleta #1" FROM atletas`,
      `SELECT "Atleta #1" FROM atletas`,
    ];
    const question = "Quanto deve a ANA SILVA? E a encarregada carla mendes, e o Bruno Teixeira?";
    const sent: unknown[] = [];
    for (const sql of bypasses) {
      llm.chatWithTools.mockImplementationOnce(
        async (opts: { system: string; user: string; executeTool: (n: string, a: Record<string, unknown>) => Promise<unknown> }) => {
          sent.push(opts.system, opts.user);
          sent.push(await opts.executeTool("consultar_dados", { sql, titulo: "t" }));
          return { answer: "Atleta #1 está ativa.", toolsUsed: ["consultar_dados"], rounds: 1 };
        },
      );
      const result = await assistant.query(question, actor);
      // The screen still gets the real names.
      expect(result.answer).toBe("Ana Silva está ativa.");
    }

    const payload = JSON.stringify(sent);
    expect(payload).not.toMatch(/ana\s*silva|carla\s*mendes|bruno\s*teixeira/i);
    expect(sent[1]).toBe("Quanto deve a Atleta #1? E a encarregada Atleta #2, e o Atleta #3?");
    // The alias round trip still works: the WHERE found the row.
    expect(payload).toContain(`"estado":"ACTIVE","nome":"Atleta #1"`);
    // The audit keeps the pseudonymized SQL only.
    expect(JSON.stringify(audit.record.mock.calls.map((call) => call[0]))).not.toMatch(/ana\s*silva|carla\s*mendes|bruno\s*teixeira/i);

    await allowlist.save("SUPER_ADMIN", before, actor, true);
  }, 60_000);

  it("public chat: only the public views as the public role, switched-off columns refused", async () => {
    if (!available) return;
    const audit = { record: vi.fn() };
    const allowlist = new AssistantSqlAllowlistService(ds.getRepository(AssistantSqlScopeView), audit as never);
    const modules = { listPublicEnabledMap: vi.fn().mockResolvedValue({ news: true }) };
    const service = new AssistantSqlService(executor, modules as never, ds, allowlist);

    let access = await service.publicAccess();
    expect(access).toMatchObject({ scope: "public", schema: SQL_SCHEMAS.public, dbRole: SQL_DB_ROLES.public });
    const ok = await service.executePublic({ sql: "SELECT titulo FROM noticias ORDER BY titulo" }, access);
    expect(ok.forLlm).toMatchObject({ linhas: [{ titulo: "Aberto" }] });
    expect(ok).not.toHaveProperty("table");

    // The admin schema, the real tables and athletes do not exist for the public scope.
    for (const sql of [
      "SELECT nome FROM atletas",
      "SELECT nome FROM assistant_admin.atletas",
      `SELECT "fullName" FROM public."Member"`,
    ]) {
      const refused = await service.executePublic({ sql }, access);
      expect(refused.audit.ok, sql).toBe(false);
      expect(JSON.stringify(refused.forLlm)).not.toContain("Ana Silva");
    }

    // A column switched off in «Acessos do assistente» is refused by name.
    const current = (await allowlist.rows("public")).map((r) => ({ name: r.viewName, enabled: r.enabled, columns: [...r.columns] }));
    const next = current.map((v) => (v.name === "noticias" ? { ...v, columns: v.columns.filter((c) => c !== "titulo") } : v));
    await allowlist.save("public", next, { id: "sa", role: "SUPER_ADMIN" }, false);
    access = await service.publicAccess();
    const hidden = await service.executePublic({ sql: "SELECT titulo FROM noticias" }, access);
    expect(hidden.audit.ok).toBe(false);

    // A whole view switched off disappears; an internal access is never run here.
    await allowlist.save("public", next.map((v) => (v.name === "noticias" ? { ...v, enabled: false } : v)), { id: "sa", role: "SUPER_ADMIN" }, false);
    access = await service.publicAccess();
    expect(access.views.map((v) => v.name)).not.toContain("noticias");
    const admin = adminSqlAccess("ADMIN", {})!;
    const wrongScope = await service.executePublic({ sql: "SELECT nome FROM atletas" }, admin);
    expect(wrongScope.forLlm).toEqual({ erro: "Consulta recusada." });

    await allowlist.save("public", current, { id: "sa", role: "SUPER_ADMIN" }, false);
  });

  it("the personal data migration moves switched-on sensitive columns down and back up", async () => {
    if (!available) return;
    await ds.query(`DELETE FROM "AssistantSqlScopeView" WHERE "scope" = 'PRESIDENT' AND "viewName" IN ('atletas', 'atletas_identificacao')`);
    await ds.query(
      `INSERT INTO "AssistantSqlScopeView" ("scope","viewName","enabled","columns") VALUES
       ('PRESIDENT','atletas',true,ARRAY['id','nome']), ('PRESIDENT','atletas_identificacao',true,ARRAY['id','nif'])`,
    );
    const rowsOf = async () =>
      (await ds.query(
        `SELECT "viewName", "columns" FROM "AssistantSqlScopeView" WHERE "scope" = 'PRESIDENT' AND "viewName" LIKE 'atletas%' ORDER BY "viewName"`,
      )) as Array<{ viewName: string; columns: string[] }>;

    // Undo the later migrations too, down to (and including) the personal data one.
    for (;;) {
      const [last] = (await ds.query(`SELECT "name" FROM "migrations" ORDER BY "id" DESC LIMIT 1`)) as Array<{ name: string }>;
      await ds.undoLastMigration({ transaction: "each" });
      if (!last || last.name === "AssistantSqlPersonalDataViews1769800000000") break;
    }
    const down = await rowsOf();
    expect(down.map((r) => r.viewName)).toEqual(["atletas"]);
    expect([...down[0]!.columns].sort()).toEqual(["id", "nif", "nome"]);
    expect((await ds.query(`SELECT to_regclass('assistant_admin.atletas_identificacao') AS t`))[0].t).toBeNull();
    // Roles are cluster-wide: another database may still use it, so only this database's grants must be gone.
    const [{ n: grants }] = (await ds.query(
      `SELECT count(*)::int AS n FROM information_schema.role_table_grants WHERE grantee = $1`,
      [ASSISTANT_PII_ROLE],
    )) as Array<{ n: number }>;
    expect(grants).toBe(0);

    await ds.runMigrations({ transaction: "each" });
    const up = await rowsOf();
    expect(up.map((r) => r.viewName)).toEqual(["atletas", "atletas_identificacao"]);
    expect([...up[0]!.columns].sort()).toEqual(["id", "nome"]);
    expect([...up[1]!.columns].sort()).toEqual(["id", "nif"]);
  }, 60_000);

  it("down removes the views and the table, and up brings them back", async () => {
    if (!available) return;
    // Undo the later migrations too, down to (and including) the views one.
    for (;;) {
      const [last] = (await ds.query(`SELECT "name" FROM "migrations" ORDER BY "id" DESC LIMIT 1`)) as Array<{ name: string }>;
      await ds.undoLastMigration({ transaction: "each" });
      if (!last || last.name === "AssistantSqlViews1769600000000") break;
    }
    const gone = (await ds.query(
      `SELECT count(*)::int AS n FROM information_schema.schemata WHERE schema_name LIKE 'assistant_%'`,
    )) as Array<{ n: number }>;
    expect(gone[0]!.n).toBe(0);
    expect((await ds.query(`SELECT to_regclass('"AssistantSqlScopeView"') AS t`))[0].t).toBeNull();
    await ds.runMigrations({ transaction: "each" });
    const back = await executor.run(`SELECT titulo FROM noticias`, PUBLIC, 10);
    expect(back.rows).toEqual([{ titulo: "Aberto" }]);
  }, 60_000);
});
