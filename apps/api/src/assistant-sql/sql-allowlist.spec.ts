import { describe, expect, it } from "vitest";
import { ADMIN_SQL_VIEWS, SQL_DB_ROLES, SQL_SCHEMAS, type SqlAccess } from "./sql-catalog";
import {
  CREDENTIAL_COLUMN_RE,
  allowlistScopeForRole,
  applyAllowlist,
  ceilingColumns,
  isAllowlistScope,
} from "./sql-allowlist";

const atletas = ADMIN_SQL_VIEWS.find((v) => v.name === "atletas")!;
const planos = ADMIN_SQL_VIEWS.find((v) => v.name === "planos")!;
const access: SqlAccess = { scope: "admin", schema: SQL_SCHEMAS.admin, dbRole: SQL_DB_ROLES.admin, views: [atletas, planos] };

describe("applyAllowlist", () => {
  it("keeps only switched-on views and columns, and lists the rest as hidden", () => {
    const result = applyAllowlist(access, [
      { viewName: "atletas", enabled: true, columns: ["id", "nome"] },
      { viewName: "planos", enabled: false, columns: ["nome"] },
    ]);
    expect(result.views.map((v) => v.name)).toEqual(["atletas"]);
    expect(Object.keys(result.views[0]!.columns)).toEqual(["id", "nome"]);
    expect(result.views[0]!.hiddenColumns).toContain("estado");
    expect(result.views[0]!.hiddenColumns).not.toContain("nome");
  });

  it("offers a personal data view only with a sensitive column on, and always with its join keys", () => {
    const identificacao = ADMIN_SQL_VIEWS.find((v) => v.name === "atletas_identificacao")!;
    const withPii: SqlAccess = { ...access, views: [atletas, identificacao] };
    const onlyKey = applyAllowlist(withPii, [
      { viewName: "atletas", enabled: true, columns: ["id"] },
      { viewName: "atletas_identificacao", enabled: true, columns: ["id"] },
    ]);
    expect(onlyKey.views.map((v) => v.name)).toEqual(["atletas"]);

    const withNif = applyAllowlist(withPii, [
      { viewName: "atletas_identificacao", enabled: true, columns: ["nif"] },
    ]);
    expect(withNif.views.map((v) => v.name)).toEqual(["atletas_identificacao"]);
    expect(Object.keys(withNif.views[0]!.columns)).toEqual(["id", "nif"]);
    expect(withNif.views[0]!.hiddenColumns).toEqual(["data_nascimento", "cartao_cidadao"]);

    const off = applyAllowlist(withPii, [{ viewName: "atletas_identificacao", enabled: false, columns: ["nif"] }]);
    expect(off.views).toEqual([]);
  });

  it("a view without a row, or with no column left, is off", () => {
    expect(applyAllowlist(access, []).views).toEqual([]);
    expect(applyAllowlist(access, [{ viewName: "atletas", enabled: true, columns: [] }]).views).toEqual([]);
  });

  it("never opens anything outside the ceiling or that looks like a credential", () => {
    const result = applyAllowlist(access, [
      { viewName: "atletas", enabled: true, columns: ["id", "password", "fullName", "token"] },
      { viewName: "cobrancas", enabled: true, columns: ["id"] },
    ]);
    expect(result.views.map((v) => v.name)).toEqual(["atletas"]);
    expect(Object.keys(result.views[0]!.columns)).toEqual(["id"]);
  });
});

describe("helpers", () => {
  it("recognises scopes and maps roles", () => {
    expect(isAllowlistScope("public")).toBe(true);
    expect(isAllowlistScope("MEMBER")).toBe(false);
    expect(allowlistScopeForRole("ADMIN")).toBe("ADMIN");
    expect(allowlistScopeForRole("public")).toBeNull();
    expect(allowlistScopeForRole("NONE")).toBeNull();
    expect(allowlistScopeForRole(undefined)).toBeNull();
  });

  it("flags credential-like names and nothing of the real views", () => {
    for (const name of ["password", "passwordHash", "token", "client_secret", "api_key", "iv", "authTag", "senha"]) {
      expect(CREDENTIAL_COLUMN_RE.test(name), name).toBe(true);
    }
    for (const view of ADMIN_SQL_VIEWS) {
      for (const column of Object.keys(ceilingColumns(view))) expect(CREDENTIAL_COLUMN_RE.test(column), column).toBe(false);
    }
  });
});
