import { describe, expect, it, vi } from "vitest";
import { KnownNames, NamePseudonymizer } from "../admin-assistant/pseudonyms";
import { SQL_LLM_ROW_CAP, SQL_TOOL_NAME, AssistantSqlService } from "./assistant-sql.service";
import { SqlRunError } from "./sql-executor";

const ALL_ON = { payments: true, enrollments: true, events: true, plans: true };

function build(opts: {
  rows?: Record<string, Array<{ viewName: string; enabled: boolean; columns: string[] }>>;
  run?: ReturnType<typeof vi.fn>;
  query?: ReturnType<typeof vi.fn>;
} = {}) {
  const executor = { run: opts.run ?? vi.fn() };
  const modules = { listPublicEnabledMap: vi.fn().mockResolvedValue(ALL_ON) };
  const dataSource = { query: opts.query ?? vi.fn().mockResolvedValue([{ n: "Ana Silva" }, { n: "Rui Costa" }]) };
  const allowlist = { rows: vi.fn(async (scope: string) => opts.rows?.[scope] ?? []) };
  const service = new AssistantSqlService(executor as never, modules as never, dataSource as never, allowlist as never);
  return { service, executor, allowlist, dataSource };
}

const ADMIN_ROWS = {
  ADMIN: [
    { viewName: "atletas", enabled: true, columns: ["id", "nome", "estado"] },
    { viewName: "cobrancas", enabled: true, columns: ["atleta_id", "em_falta_euros", "estado"] },
  ],
  public: [{ viewName: "eventos", enabled: true, columns: ["titulo", "data_inicio"] }],
};

describe("AssistantSqlService access", () => {
  it("is the code ceiling intersected with what is switched on for the role", async () => {
    const { service, allowlist } = build({ rows: ADMIN_ROWS });
    const access = (await service.accessForRole("ADMIN"))!;
    expect(allowlist.rows).toHaveBeenCalledWith("ADMIN");
    expect(access.views.map((v) => v.name)).toEqual(["atletas", "cobrancas"]);
    expect(Object.keys(access.views[0]!.columns)).toEqual(["id", "nome", "estado"]);
  });

  it("has no access for roles without the area, unknown roles or nothing switched on", async () => {
    const { service } = build({ rows: { EDITOR: [{ viewName: "faq", enabled: true, columns: ["pergunta"] }] } });
    expect(await service.accessForRole("EDITOR")).toBeNull();
    expect(await service.accessForRole("NONE")).toBeNull();
    expect(await service.accessForRole("SUPER_ADMIN")).toBeNull();
  });

  it("public access uses the public allowlist", async () => {
    const { service } = build({ rows: ADMIN_ROWS });
    const access = await service.publicAccess();
    expect(access.scope).toBe("public");
    expect(access.views.map((v) => v.name)).toEqual(["eventos"]);
  });

  it("describes only the switched-on views and columns to the model", async () => {
    const { service } = build({ rows: ADMIN_ROWS });
    const def = service.toolDefinition((await service.accessForRole("ADMIN"))!);
    expect(def.function.name).toBe(SQL_TOOL_NAME);
    expect(def.function.description).toContain("atletas(id, nome, estado[ACTIVE, PAUSED ou LEFT]): ");
    expect(def.function.description).toContain("cobrancas(atleta_id[atletas.id], em_falta_euros, estado[");
    expect(def.function.description).not.toContain("nif");
    expect(def.function.description).not.toContain("numero_socio");
    expect(def.function.description).not.toContain("pagamentos(");
  });

  it("the whole tool stays small: rules plus one short line per view", async () => {
    const { service } = build({ rows: ADMIN_ROWS });
    const def = service.toolDefinition((await service.accessForRole("ADMIN"))!);
    const lines = def.function.description.split("\n");
    expect(lines.filter((line) => /^[a-z_]+\(/.test(line))).toHaveLength(2);
    // Rules (functions, limits, pseudonyms), the two views and the JSON schema of the arguments.
    expect(JSON.stringify(def).length).toBeLessThan(1_800);
  });
});

describe("AssistantSqlService.loadKnownNames", () => {
  it("loads names of athletes, people and requests", async () => {
    const { service } = build();
    expect((await service.loadKnownNames()).size).toBe(2);
  });

  it("refuses to run when names cannot be loaded (never leaks)", async () => {
    const { service } = build({ query: vi.fn().mockRejectedValue(new Error("db down")) });
    await expect(service.loadKnownNames()).rejects.toBeInstanceOf(SqlRunError);
  });
});

describe("AssistantSqlService.execute", () => {
  async function setup(run: ReturnType<typeof vi.fn>) {
    const ctx = build({ rows: ADMIN_ROWS, run });
    const access = (await ctx.service.accessForRole("ADMIN"))!;
    const names = new NamePseudonymizer();
    const known = new KnownNames(["Ana Silva", "Rui Costa"]);
    return { ...ctx, access, names, known };
  }

  it("validates, runs, keeps real names for the admin and sends pseudonyms to the model", async () => {
    const run = vi.fn().mockResolvedValue({
      columns: ["nome", "falta"],
      rows: [{ nome: "Ana Silva", falta: 30 }, { nome: "Rui Costa (sénior)", falta: 15 }],
      truncated: true,
    });
    const { service, access, names, known } = await setup(run);
    names.aliasFor("Ana Silva");
    const outcome = await service.execute(
      {
        sql: "SELECT a.nome, sum(c.em_falta_euros) AS falta FROM atletas a JOIN cobrancas c ON c.atleta_id = a.id WHERE a.nome = 'Atleta #1' GROUP BY a.nome",
        titulo: "  Em  falta  ",
      },
      access,
      names,
      known,
    );
    expect(run.mock.calls[0]![0]).toContain("a.nome = 'Ana Silva'");
    expect(run.mock.calls[0]![0]).toContain("LIMIT 101");
    expect(outcome.table).toMatchObject({ title: "Em falta", truncated: true, rows: [{ nome: "Ana Silva", falta: 30 }, { nome: "Rui Costa (sénior)", falta: 15 }] });
    expect(outcome.table!.sql).toContain("'Ana Silva'");
    const sent = JSON.stringify(outcome.forLlm);
    expect(sent).not.toContain("Ana Silva");
    expect(sent).not.toContain("Rui Costa");
    expect(sent).toContain("Atleta #1");
    expect(outcome.forLlm).toMatchObject({ total_linhas: 2, linhas_enviadas: 2 });
    expect(outcome.forLlm.aviso).toBeDefined();
    expect(outcome.audit).toMatchObject({ ok: true, rows: 2, views: ["atletas", "cobrancas"] });
    expect(outcome.audit.sql).toContain("'Atleta #1'");
  });

  it("caps the rows sent to the model", async () => {
    const rows = Array.from({ length: 80 }, (_, i) => ({ id: i }));
    const { service, access, names, known } = await setup(vi.fn().mockResolvedValue({ columns: ["id"], rows, truncated: false }));
    const outcome = await service.execute({ sql: "SELECT id FROM atletas" }, access, names, known);
    expect((outcome.forLlm.linhas as unknown[]).length).toBe(SQL_LLM_ROW_CAP);
    expect(outcome.forLlm.total_linhas).toBe(80);
    expect(outcome.table!.title).toBe("Resultado da consulta");
  });

  it("returns the validator's reason to the model without running anything", async () => {
    const run = vi.fn();
    const { service, access, names, known } = await setup(run);
    const outcome = await service.execute({ sql: "SELECT nif FROM atletas" }, access, names, known);
    expect(run).not.toHaveBeenCalled();
    expect(outcome.table).toBeUndefined();
    expect(outcome.audit.ok).toBe(false);
    expect(String(outcome.forLlm.erro)).toMatch(/nif/);
    const missing = await service.execute({}, access, names, known);
    expect(missing.audit.ok).toBe(false);
  });

  it("turns database refusals into a message and rethrows anything else", async () => {
    const { service, access, names, known } = await setup(vi.fn().mockRejectedValue(new SqlRunError("Sem acesso a esses dados.", "42501")));
    const outcome = await service.execute({ sql: "SELECT id FROM atletas" }, access, names, known);
    expect(outcome.forLlm).toEqual({ erro: "Sem acesso a esses dados." });
    expect(outcome.audit).toMatchObject({ ok: false, error: "Sem acesso a esses dados." });
    const other = await setup(vi.fn().mockRejectedValue(new Error("bug")));
    await expect(other.service.execute({ sql: "SELECT id FROM atletas" }, other.access, other.names, other.known)).rejects.toThrow("bug");
  });

  it("accepts coalesce, nullif, greatest and CASE", async () => {
    const run = vi.fn().mockResolvedValue({ columns: [], rows: [], truncated: false });
    const { service, access, names, known } = await setup(run);
    const outcome = await service.execute(
      { sql: "SELECT coalesce(sum(em_falta_euros), 0), nullif(count(*), 0), greatest(1, 2), CASE WHEN estado = 'PAID' THEN 1 ELSE 0 END FROM cobrancas GROUP BY estado" },
      access,
      names,
      known,
    );
    expect(outcome.audit.ok).toBe(true);
  });
});

describe("AssistantSqlService public chat", () => {
  async function setup(run: ReturnType<typeof vi.fn>) {
    const ctx = build({ rows: ADMIN_ROWS, run });
    return { ...ctx, access: await ctx.service.publicAccess() };
  }

  it("describes the tool for visitors without pseudonyms and asks to never show the query", async () => {
    const { service, access } = await setup(vi.fn());
    const text = service.toolDefinition(access).function.description;
    expect(text).toMatch(/Nunca mostres a consulta/);
    expect(text).not.toMatch(/pseudónimos/);
    expect(text).toMatch(/^eventos\(titulo\): /m);
    const admin = service.toolDefinition((await service.accessForRole("ADMIN"))!).function.description;
    expect(admin).toMatch(/pseudónimos/);
  });

  it("runs as the public role and sends only rows to the model, never a table", async () => {
    const rows = Array.from({ length: 60 }, (_, i) => ({ titulo: `Evento ${i}` }));
    const run = vi.fn().mockResolvedValue({ columns: ["titulo"], rows, truncated: true });
    const { service, access } = await setup(run);
    const outcome = await service.executePublic({ sql: "SELECT titulo FROM eventos", limite: 60 }, access);
    expect(run.mock.calls[0]![1]).toMatchObject({ schema: "assistant_public", dbRole: "vh_assistant_public" });
    expect(outcome.table).toBeUndefined();
    expect(outcome.forLlm).toMatchObject({ total_linhas: 60, linhas_enviadas: SQL_LLM_ROW_CAP });
    expect(outcome.forLlm.aviso).toBeDefined();
    expect(outcome.audit).toMatchObject({ ok: true, rows: 60, views: ["eventos"] });
  });

  it("refuses columns switched off, other scopes and admin views", async () => {
    const run = vi.fn();
    const { service, access } = await setup(run);
    expect((await service.executePublic({ sql: "SELECT descricao FROM eventos" }, access)).audit.ok).toBe(false);
    expect((await service.executePublic({ sql: "SELECT nome FROM atletas" }, access)).audit.ok).toBe(false);
    expect((await service.executePublic({}, access)).audit.ok).toBe(false);
    const admin = (await service.accessForRole("ADMIN"))!;
    expect((await service.executePublic({ sql: "SELECT nome FROM atletas" }, admin)).forLlm).toEqual({ erro: "Consulta recusada." });
    const forged = { ...access, dbRole: "vh_assistant_admin" as const };
    expect((await service.executePublic({ sql: "SELECT titulo FROM eventos" }, forged)).audit.ok).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });

  it("never offers a sensitive column to the public, even if a row asks for it", async () => {
    const { service } = build({
      rows: { public: [{ viewName: "eventos", enabled: true, columns: ["titulo", "segredo_teste"] }] },
    });
    const access = await service.publicAccess();
    expect(Object.keys(access.views[0]!.columns)).toEqual(["titulo"]);
  });

  it("turns database refusals into a message and rethrows anything else", async () => {
    const { service, access } = await setup(vi.fn().mockRejectedValue(new SqlRunError("Sem acesso a esses dados.", "42501")));
    expect((await service.executePublic({ sql: "SELECT titulo FROM eventos" }, access)).forLlm).toEqual({ erro: "Sem acesso a esses dados." });
    const other = await setup(vi.fn().mockRejectedValue(new Error("bug")));
    await expect(other.service.executePublic({ sql: "SELECT titulo FROM eventos" }, other.access)).rejects.toThrow("bug");
  });
});
