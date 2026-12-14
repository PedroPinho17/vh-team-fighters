import { describe, expect, it } from "vitest";
import { assistantActions, assistantToolLabel, readQueriesLabel } from "./admin-assistant-actions";
import { conversationTitle, rememberConversation, RECENT_CONVERSATIONS_MAX } from "./admin-assistant-history";
import { assistantSuggestionGroups } from "./assistant";
import { paymentsFiltersFromSearch } from "./payments-filters";
import { PUBLIC_MODULE_DEFAULTS } from "./modules";

const row = { atleta: "Atleta #1" };

describe("assistantActions", () => {
  it("opens overdue charges in Pagamentos with the filter, exports and prepares a reminder", () => {
    const actions = assistantActions({
      toolsUsed: ["listOverdueMembers"],
      tables: [{ title: "Em atraso", columns: ["atleta"], rows: [row] }],
    });
    expect(actions.open).toEqual({ module: "Pagamentos", href: "/admin/pagamentos?atraso=1" });
    expect(actions.csv).toHaveLength(1);
    expect(actions.reminderHref).toBe("/admin/emails/payment_overdue");
  });

  it("only offers a reminder when someone owes money, and no CSV for empty tables", () => {
    const actions = assistantActions({
      toolsUsed: ["listRecentEnrollments"],
      tables: [{ title: "Pedidos", columns: ["nome"], rows: [] }],
    });
    expect(actions.open?.href).toBe("/admin/enrollments");
    expect(actions.csv).toEqual([]);
    expect(actions.reminderHref).toBeNull();
  });

  it("finds the module of a free question from its query", () => {
    const actions = assistantActions({
      toolsUsed: ["consultar_dados"],
      tables: [{ title: "x", columns: ["n"], rows: [row], sql: "select * from socios where quota_em_atraso" }],
    });
    expect(actions.open?.module).toBe("Sócios");
  });

  it("names the read tools and counts the queries in pt-PT", () => {
    expect(assistantToolLabel("listOverdueMembers")).toBe("Cobranças em atraso");
    expect(assistantToolLabel("desconhecida")).toBe("desconhecida");
    expect(readQueriesLabel(1)).toBe("1 consulta de leitura");
    expect(readQueriesLabel(3)).toBe("3 consultas de leitura");
  });
});

describe("paymentsFiltersFromSearch", () => {
  it("reads overdue (all months), status, month and search, ignoring unknown values", () => {
    expect(paymentsFiltersFromSearch("?atraso=1")).toEqual({ overdueOnly: true, period: "" });
    expect(paymentsFiltersFromSearch("?estado=PENDING&periodo=2026-11&procurar=%20Ana%20")).toEqual({
      status: "PENDING",
      period: "2026-11",
      search: "Ana",
    });
    expect(paymentsFiltersFromSearch("?estado=APAGAR&periodo=ontem")).toEqual({});
  });
});

describe("recent conversations", () => {
  it("keeps the newest first, without duplicates, up to the limit", () => {
    let list = [] as ReturnType<typeof rememberConversation>;
    for (let i = 0; i < RECENT_CONVERSATIONS_MAX + 2; i += 1) {
      list = rememberConversation(list, { id: `c${i}`, title: `P${i}`, updatedAt: "2026-12-14" });
    }
    expect(list).toHaveLength(RECENT_CONVERSATIONS_MAX);
    expect(list[0].id).toBe(`c${RECENT_CONVERSATIONS_MAX + 1}`);
    list = rememberConversation(list, { id: list[3].id, title: "de novo", updatedAt: "2026-12-15" });
    expect(list[0].title).toBe("de novo");
    expect(new Set(list.map((c) => c.id)).size).toBe(list.length);
  });

  it("shortens long titles", () => {
    expect(conversationTitle("  Quem   tem\nquotas? ")).toBe("Quem tem quotas?");
    expect(conversationTitle("x".repeat(120))).toHaveLength(80);
  });
});

describe("assistantSuggestionGroups", () => {
  it("groups by Pagamentos, Sócios and Inscrições, leaving out modules that are off", () => {
    const all = assistantSuggestionGroups({ ...PUBLIC_MODULE_DEFAULTS, payments: true, membership: true, enrollments: true }, "ADMIN");
    expect(all.map((g) => g.theme)).toEqual(["Pagamentos", "Sócios", "Inscrições"]);
    const noMembers = assistantSuggestionGroups({ ...PUBLIC_MODULE_DEFAULTS, payments: true, membership: false, enrollments: false }, "ADMIN");
    expect(noMembers.map((g) => g.theme)).toEqual(["Pagamentos"]);
    expect(assistantSuggestionGroups(PUBLIC_MODULE_DEFAULTS, "EDITOR")[0].theme).toBe("Site");
  });
});
