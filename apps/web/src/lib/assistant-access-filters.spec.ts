import { beforeEach, describe, expect, it, vi } from "vitest";

const { adminFetch } = vi.hoisted(() => ({ adminFetch: vi.fn() }));
vi.mock("@/lib/admin-api", () => ({ adminFetch }));

import {
  accessFilterCounts,
  accessSummary,
  chatSelectableViews,
  draftFromScope,
  fetchChatViews,
  filterAccessViews,
  matchesAccessFilter,
  normalizeAccessSearch,
  searchChatViews,
  viewColumnsBadge,
  type AccessScope,
  type AccessView,
  type AssistantAccessMap,
} from "./assistant-access";

const col = (name: string, enabled: boolean, sensitive = false, description = "") => ({
  name,
  description,
  sensitive,
  enabled,
});
const atletas: AccessView = {
  name: "atletas",
  description: "Atletas e sócios.",
  enabled: true,
  modules: [],
  activeNow: true,
  columns: [col("nome", true), col("nif", false, true, "Número de contribuinte")],
};
const inscricoes: AccessView = {
  name: "inscricoes",
  description: "Inscrições.",
  enabled: false,
  modules: [],
  activeNow: true,
  columns: [col("estado", true)],
};
const eventos: AccessView = {
  name: "eventos",
  description: "Eventos.",
  enabled: true,
  modules: ["events"],
  activeNow: false,
  columns: [col("titulo", true)],
};
const planos: AccessView = {
  name: "planos",
  description: "Planos.",
  enabled: true,
  modules: [],
  activeNow: true,
  columns: [col("nome", false)],
};
const views = [atletas, inscricoes];
const scope: AccessScope = { key: "ADMIN", hasAccess: true, dbRole: "r", schema: "s", views };

describe("access search and filters", () => {
  it("normalizes accents, case and spaces", () => {
    expect(normalizeAccessSearch("  Inscrições   DO clube ")).toBe("inscricoes do clube");
  });

  it("filters by state, personal data and search over title, name and columns", () => {
    const draft = draftFromScope(scope);
    expect(filterAccessViews(views, draft, "", "all").map((v) => v.name)).toEqual(["atletas", "inscricoes"]);
    expect(filterAccessViews(views, draft, "", "on").map((v) => v.name)).toEqual(["atletas"]);
    expect(filterAccessViews(views, draft, "", "off").map((v) => v.name)).toEqual(["inscricoes"]);
    expect(filterAccessViews(views, draft, "", "sensitive").map((v) => v.name)).toEqual(["atletas"]);
    expect(filterAccessViews(views, draft, "INSCRICOES", "all").map((v) => v.name)).toEqual(["inscricoes"]);
    expect(filterAccessViews(views, draft, "contribuinte", "all").map((v) => v.name)).toEqual(["atletas"]);
    expect(filterAccessViews(views, draft, "estado", "all").map((v) => v.name)).toEqual(["inscricoes"]);
    expect(filterAccessViews(views, draft, "nada", "all")).toEqual([]);
    expect(matchesAccessFilter(atletas, undefined, "on")).toBe(false);
  });

  it("counts each filter with the search applied", () => {
    const draft = draftFromScope(scope);
    expect(accessFilterCounts(views, draft, "")).toEqual({ all: 2, on: 1, off: 1, sensitive: 1 });
    expect(accessFilterCounts(views, draft, "estado")).toEqual({ all: 1, on: 0, off: 1, sensitive: 0 });
  });

  it("summarises views and columns on, counting only views that are on", () => {
    expect(accessSummary(views, draftFromScope(scope))).toEqual({ viewsOn: 1, views: 2, columnsOn: 1 });
    expect(accessSummary(views, [])).toEqual({ viewsOn: 0, views: 2, columnsOn: 0 });
  });

  it("badges columns on and personal data on", () => {
    expect(viewColumnsBadge(atletas, { name: "atletas", enabled: true, columns: ["nome"] })).toEqual({
      on: 1,
      total: 2,
      sensitiveOn: false,
    });
    expect(viewColumnsBadge(atletas, { name: "atletas", enabled: true, columns: ["nome", "nif"] }).sensitiveOn).toBe(true);
    expect(viewColumnsBadge(atletas, undefined)).toEqual({ on: 0, total: 2, sensitiveOn: false });
  });
});

describe("chat tables", () => {
  const withNif: AccessView = { ...atletas, columns: [col("nome", true), col("nif", true, true)] };
  const map = (scopeViews: AccessView[], hasAccess = true): AssistantAccessMap =>
    ({ scopes: [{ key: "ADMIN", hasAccess, dbRole: "r", schema: "s", views: scopeViews }] }) as unknown as AssistantAccessMap;

  beforeEach(() => adminFetch.mockReset());

  it("offers only views on, active now, with columns on and personal data views only with personal data on", () => {
    expect(chatSelectableViews(map([atletas, inscricoes, eventos, planos, withNif]), "ADMIN")).toEqual([
      { name: "atletas", description: "Atletas e sócios" },
    ]);
    expect(chatSelectableViews(map([atletas]), "ADMIN")).toEqual([]);
    expect(chatSelectableViews(map([withNif], false), "ADMIN")).toEqual([]);
    expect(chatSelectableViews(map([withNif]), "PRESIDENT")).toEqual([]);
    expect(chatSelectableViews(null, "ADMIN")).toEqual([]);
  });

  it("fetches the caller's tables and hides the chooser on any failure", async () => {
    adminFetch.mockResolvedValueOnce(map([withNif]));
    expect(await fetchChatViews("ADMIN")).toEqual([{ name: "atletas", description: "Atletas e sócios" }]);
    expect(adminFetch).toHaveBeenCalledWith("/api/admin/assistant/access");
    adminFetch.mockRejectedValueOnce(new Error("offline"));
    expect(await fetchChatViews("ADMIN")).toEqual([]);
  });

  it("searches chat tables by title or technical name", () => {
    const list = [
      { name: "atletas", description: "Atletas e sócios" },
      { name: "inscricoes", description: "Inscrições" },
    ];
    expect(searchChatViews(list, "")).toEqual(list);
    expect(searchChatViews(list, "socios").map((v) => v.name)).toEqual(["atletas"]);
    expect(searchChatViews(list, "INSCRI").map((v) => v.name)).toEqual(["inscricoes"]);
  });
});
