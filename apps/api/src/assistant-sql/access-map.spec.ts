import { describe, expect, it } from "vitest";
import { ASSISTANT_ALWAYS_BLOCKED, buildAssistantAccessMap } from "./access-map";

const rows = {
  public: [{ viewName: "pessoas", enabled: true, columns: ["nome"] }],
  SUPER_ADMIN: [
    { viewName: "atletas", enabled: true, columns: ["id", "nome"] },
    { viewName: "atletas_identificacao", enabled: true, columns: ["id", "nif"] },
  ],
  ADMIN: [],
  PRESIDENT: [],
  EDITOR: [{ viewName: "eventos", enabled: true, columns: ["titulo"] }],
};

describe("buildAssistantAccessMap", () => {
  it("lists every scope from the same catalog, with switched-on state and sensitive flags", () => {
    const map = buildAssistantAccessMap(rows, { events: true, payments: true }, "SUPER_ADMIN");
    expect(map.editable).toBe(true);
    expect(map.scopes.map((s) => s.key)).toEqual(["public", "SUPER_ADMIN", "ADMIN", "PRESIDENT", "EDITOR", "NONE"]);
    const sa = map.scopes.find((s) => s.key === "SUPER_ADMIN")!;
    const atletas = sa.views.find((v) => v.name === "atletas")!;
    expect(atletas.columns.some((c) => c.sensitive)).toBe(false);
    const ident = sa.views.find((v) => v.name === "atletas_identificacao")!;
    const contactos = sa.views.find((v) => v.name === "atletas_contactos")!;
    expect(atletas.enabled).toBe(true);
    expect(atletas.activeNow).toBe(true);
    expect(ident.columns.find((c) => c.name === "nif")).toEqual(
      expect.objectContaining({ sensitive: true, enabled: true }),
    );
    expect(contactos.columns.find((c) => c.name === "email")).toEqual(
      expect.objectContaining({ sensitive: true, enabled: false }),
    );
    expect(sa.views.find((v) => v.name === "cobrancas")?.enabled).toBe(false);
    expect(sa.dbRole).toBe("vh_assistant_admin");
  });

  it("shows the public scope without sensitive columns and EDITOR / NONE without access", () => {
    const map = buildAssistantAccessMap(rows, {}, "ADMIN");
    expect(map.editable).toBe(false);
    const pub = map.scopes.find((s) => s.key === "public")!;
    expect(pub.hasAccess).toBe(true);
    expect(pub.views.flatMap((v) => v.columns).some((c) => c.sensitive)).toBe(false);
    const editor = map.scopes.find((s) => s.key === "EDITOR")!;
    expect(editor.hasAccess).toBe(false);
    expect(editor.dbRole).toBe("vh_assistant_editor");
    expect(editor.views.find((v) => v.name === "eventos")).toMatchObject({ enabled: true, activeNow: false });
    expect(editor.views.map((v) => v.name)).not.toContain("cobrancas");
    expect(map.scopes.find((s) => s.key === "NONE")).toEqual({ key: "NONE", hasAccess: false, dbRole: null, schema: null, views: [] });
    expect(map.alwaysBlocked).toBe(ASSISTANT_ALWAYS_BLOCKED);
    expect(map.limits).toEqual({ defaultRows: 100, maxRows: 500, timeoutSeconds: 5 });
  });

  it("marks views of modules that are off as not active now", () => {
    const map = buildAssistantAccessMap({ ...rows, public: [{ viewName: "eventos", enabled: true, columns: ["titulo"] }] }, { events: false }, "SUPER_ADMIN");
    expect(map.scopes[0]!.views.find((v) => v.name === "eventos")).toMatchObject({ enabled: true, activeNow: false, modules: ["events"] });
    const missing = buildAssistantAccessMap({} as never, {}, "SUPER_ADMIN");
    expect(missing.scopes[0]!.views.every((v) => !v.enabled)).toBe(true);
  });
});
