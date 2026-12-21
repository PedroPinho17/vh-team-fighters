import { describe, expect, it } from "vitest";
import { parse } from "libpg-query";
import {
  ASSISTANT_ADMIN_VIEW_SQL_CURRENT as ASSISTANT_ADMIN_VIEW_SQL,
  ASSISTANT_PII_VIEWS,
  ASSISTANT_EDITOR_VIEWS,
  ASSISTANT_PUBLIC_VIEW_SQL,
  ASSISTANT_SENSITIVE_COLUMNS_CURRENT as ASSISTANT_SENSITIVE_COLUMNS,
} from "@vh/database";
import {
  ADMIN_SQL_VIEWS,
  PUBLIC_SQL_VIEWS,
  SQL_DB_ROLES,
  PERSONAL_DATA_VIEW_NAMES,
  adminSqlAccess,
  dbRoleForQuery,
  describeSqlViews,
  publicSqlAccess,
} from "./sql-catalog";
import { applyAllowlist, ceilingColumns } from "./sql-allowlist";

const ALL_ON = { payments: true, membership: true, enrollments: true, events: true, news: true, gallery: true, faq: true, sponsors: true, history: true, association: true, plans: true };

/** Output column names of a view body, read with Postgres' own parser. */
async function outputColumns(body: string): Promise<string[]> {
  const tree = (await parse(body)) as { stmts: Array<{ stmt: { SelectStmt: { targetList: Array<{ ResTarget: { name?: string } }> } } }> };
  return tree.stmts[0]!.stmt.SelectStmt.targetList.map((t) => t.ResTarget.name ?? "");
}

describe("catalog ↔ migration", () => {
  it("every admin view of the catalog has exactly the columns of the migration (normal + sensitive)", async () => {
    expect(ADMIN_SQL_VIEWS.map((v) => v.name).sort()).toEqual(Object.keys(ASSISTANT_ADMIN_VIEW_SQL).sort());
    for (const view of ADMIN_SQL_VIEWS) {
      const columns = await outputColumns(ASSISTANT_ADMIN_VIEW_SQL[view.name]!);
      expect([...Object.keys(view.columns), ...Object.keys(view.sensitive ?? {})].sort(), view.name).toEqual(
        [...columns].sort(),
      );
      expect(Object.keys(view.sensitive ?? {}).sort(), view.name).toEqual(
        [...(ASSISTANT_SENSITIVE_COLUMNS[view.name] ?? [])].sort(),
      );
    }
  });

  it("every public view of the catalog has exactly the columns of the migration and nothing sensitive", async () => {
    expect(PUBLIC_SQL_VIEWS.map((v) => v.name).sort()).toEqual(Object.keys(ASSISTANT_PUBLIC_VIEW_SQL).sort());
    for (const view of PUBLIC_SQL_VIEWS) {
      expect(view.sensitive, view.name).toBeUndefined();
      const columns = await outputColumns(ASSISTANT_PUBLIC_VIEW_SQL[view.name]!);
      expect(Object.keys(view.columns).sort(), view.name).toEqual([...columns].sort());
    }
  });

  it("public views never read contacts, NIF, notes or unpublished rows", () => {
    const sql = Object.values(ASSISTANT_PUBLIC_VIEW_SQL).join("\n");
    for (const column of ["nif", "email", "phone", "address", "notes", "guardianName", "citizenCardNumber", "birthDate", "message"]) {
      expect(sql).not.toContain(`"${column}"`);
    }
    for (const table of ["Member", "Charge", "Payment", "Enrollment", "user", "BillingSettings", "Sponsor"]) {
      expect(sql).not.toContain(`public."${table}"`);
    }
    expect(ASSISTANT_PUBLIC_VIEW_SQL.pessoas).toContain(`"published" AND pe."publicationConsent"`);
    expect(ASSISTANT_PUBLIC_VIEW_SQL.eventos).toContain(`WHERE ev."published"`);
  });

  it("sensitive columns live only in the personal data views, which carry their join keys", () => {
    const pii = ADMIN_SQL_VIEWS.filter((v) => v.personalData);
    expect(pii.map((v) => v.name).sort()).toEqual(Object.keys(ASSISTANT_PII_VIEWS).sort());
    expect([...PERSONAL_DATA_VIEW_NAMES].sort()).toEqual(Object.keys(ASSISTANT_PII_VIEWS).sort());
    for (const view of ADMIN_SQL_VIEWS) {
      if (!view.personalData) {
        expect(Object.keys(view.sensitive ?? {}), view.name).toEqual([]);
        continue;
      }
      expect([...view.personalData.keys], view.name).toEqual([...ASSISTANT_PII_VIEWS[view.name]!.keys]);
      for (const key of view.personalData.keys) expect(view.columns, view.name).toHaveProperty(key);
      expect(Object.keys(view.sensitive ?? {}).length, view.name).toBeGreaterThan(0);
    }
  });

  it("no view ever reads a credential", () => {
    const sql = [...Object.values(ASSISTANT_ADMIN_VIEW_SQL), ...Object.values(ASSISTANT_PUBLIC_VIEW_SQL)].join("\n");
    expect(sql).not.toMatch(/password|token|secret|Ciphertext|passwordIv|AuthTag|public\."account"|public\."session"/i);
  });

  it("the content-only role only gets site views", () => {
    for (const name of ASSISTANT_EDITOR_VIEWS) {
      expect(ADMIN_SQL_VIEWS.find((v) => v.name === name)?.area).toMatch(/^site\./);
    }
  });
});

describe("adminSqlAccess", () => {
  it.each(["SUPER_ADMIN", "ADMIN", "PRESIDENT"])("%s gets every admin view as vh_assistant_admin", (role) => {
    const access = adminSqlAccess(role, ALL_ON)!;
    expect(access.dbRole).toBe(SQL_DB_ROLES.admin);
    expect(access.views.map((v) => v.name)).toEqual(expect.arrayContaining(["cobrancas", "pagamentos", "atletas", "utilizadores"]));
  });

  it.each(["EDITOR", "NONE", "MEMBER", "", undefined, null])("%s has no access (no «Assistente» area)", (role) => {
    expect(adminSqlAccess(role, ALL_ON)).toBeNull();
  });

  it("an EDITOR given the area would still get content views only, as the content-only role", () => {
    const canFn = (role: unknown, area: string) => area === "clube.assistente" || area.startsWith("site.");
    const access = adminSqlAccess("EDITOR", ALL_ON, canFn as never)!;
    expect(access.dbRole).toBe(SQL_DB_ROLES.editor);
    const names = access.views.map((v) => v.name);
    expect(names).toContain("eventos");
    for (const forbidden of ["cobrancas", "pagamentos", "atletas", "inscricoes", "patrocinios_valores", "utilizadores"]) {
      expect(names).not.toContain(forbidden);
    }
  });

  it("an EDITOR wrongly given money areas is still capped to site views", () => {
    const access = adminSqlAccess("EDITOR", ALL_ON, () => true)!;
    expect(access.dbRole).toBe(SQL_DB_ROLES.editor);
    expect(access.views.every((v) => v.area?.startsWith("site."))).toBe(true);
  });

  it("returns null when the role passes but no view is left", () => {
    expect(adminSqlAccess("ADMIN", ALL_ON, (_r, area) => area === "clube.assistente")).toBeNull();
  });

  it("follows the module flags", () => {
    const names = adminSqlAccess("ADMIN", { enrollments: false, events: false })!.views.map((v) => v.name);
    expect(names).not.toContain("cobrancas");
    expect(names).not.toContain("inscricoes");
    expect(names).not.toContain("eventos");
    expect(names).toContain("planos");
    expect(adminSqlAccess("ADMIN", { membership: true })!.views.map((v) => v.name)).toContain("cobrancas");
  });
});

describe("publicSqlAccess", () => {
  it("offers price groups or public plans depending on the plans module", () => {
    expect(publicSqlAccess({}).views.map((v) => v.name)).toContain("precos");
    expect(publicSqlAccess({}).views.map((v) => v.name)).not.toContain("planos");
    const withPlans = publicSqlAccess({ plans: true }).views.map((v) => v.name);
    expect(withPlans).toContain("planos");
    expect(withPlans).not.toContain("precos");
    expect(publicSqlAccess({}).dbRole).toBe(SQL_DB_ROLES.public);
  });
});

describe("describeSqlViews", () => {
  it("one line per view, name(columns): description, with switched-on columns only", () => {
    const text = describeSqlViews([
      { name: "x", description: "Vista X.", columns: { a: "coluna a", b: "coluna b" }, sensitive: { nif: "NIF" } },
      { name: "y", description: "Vista Y.", columns: { c: "coluna c" } },
    ]);
    expect(text).toBe("x(a, b): Vista X.\ny(c): Vista Y.");
  });

  it("keeps a column's description only when it lists the values or names the join", () => {
    const text = describeSqlViews([
      {
        name: "cobrancas",
        description: "Cobranças.",
        columns: {
          id: "identificador interno",
          estado: "PENDING, PARTIAL, PAID ou WAIVED (isenta)",
          plano_id: "plano de treino (planos.id)",
          nif: "NIF",
        },
      },
    ]);
    expect(text).toBe("cobrancas(id, estado[PENDING, PARTIAL, PAID ou WAIVED (isenta)], plano_id[planos.id], nif): Cobranças.");
  });

  it("built after the allowlist: switched-off views, hidden and sensitive columns never appear", () => {
    const ceiling = adminSqlAccess("SUPER_ADMIN", ALL_ON)!;
    const access = applyAllowlist(ceiling, [
      { viewName: "atletas", enabled: true, columns: ["id", "nome", "estado"] },
      { viewName: "atletas_identificacao", enabled: true, columns: [] },
      { viewName: "cobrancas", enabled: false, columns: ["id", "estado"] },
    ]);
    const text = describeSqlViews(access.views);
    expect(text).toBe(
      "atletas(id, nome, estado[ACTIVE, PAUSED ou LEFT]): Atletas e sócios do clube (sem contactos nem dados pessoais sensíveis).",
    );
    for (const absent of ["numero_socio", "nif", "data_nascimento", "cobrancas", "atletas_identificacao"]) {
      expect(text).not.toContain(absent);
    }
  });

  it("a sensitive column appears only after it was switched on, with its view", () => {
    const ceiling = adminSqlAccess("SUPER_ADMIN", ALL_ON)!;
    const access = applyAllowlist(ceiling, [{ viewName: "atletas_identificacao", enabled: true, columns: ["nif"] }]);
    expect(describeSqlViews(access.views)).toMatch(/^atletas_identificacao\(id\[atletas\.id\], nif\): /);
  });

  it("every view and every column switched on still fits a small budget", () => {
    const ceiling = adminSqlAccess("SUPER_ADMIN", ALL_ON)!;
    const access = applyAllowlist(
      ceiling,
      ceiling.views.map((v) => ({ viewName: v.name, enabled: true, columns: Object.keys(ceilingColumns(v)) })),
    );
    const text = describeSqlViews(access.views);
    expect(access.views.length).toBe(ceiling.views.length);
    expect(text.split("\n")).toHaveLength(access.views.length);
    // Was ~10 000 characters with a description per column.
    expect(text.length).toBeLessThan(6_500);
    for (const view of access.views) {
      for (const column of Object.keys(view.columns)) expect(text).toMatch(new RegExp(`\\b${column}\\b`));
    }
  });
});

describe("dbRoleForQuery", () => {
  const admin = adminSqlAccess("SUPER_ADMIN", ALL_ON)!;

  it("uses the personal data role only when the query reads an offered personal data view", () => {
    expect(dbRoleForQuery(admin, ["atletas"])).toBe(SQL_DB_ROLES.admin);
    expect(dbRoleForQuery(admin, ["atletas", "atletas_identificacao"])).toBe(SQL_DB_ROLES.adminPii);
  });

  it("never upgrades a view that was not offered, nor another role", () => {
    const withoutPii = { ...admin, views: admin.views.filter((v) => !v.personalData) };
    expect(dbRoleForQuery(withoutPii, ["atletas_identificacao"])).toBe(SQL_DB_ROLES.admin);
    expect(dbRoleForQuery({ dbRole: SQL_DB_ROLES.editor, views: admin.views }, ["atletas_identificacao"])).toBe(
      SQL_DB_ROLES.editor,
    );
    expect(dbRoleForQuery(publicSqlAccess(ALL_ON), ["atletas_identificacao"])).toBe(SQL_DB_ROLES.public);
  });
});
