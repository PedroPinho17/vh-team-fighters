import { describe, expect, it } from "vitest";
import {
  ADMIN_SECTIONS,
  adminNavBlocks,
  adminNavTitle,
  canSeeBillingNav,
  filterAdminSections,
  groupAdminSections,
  isAdminNavActive,
  type AdminNavSection,
} from "./admin-nav";
import { PUBLIC_MODULE_DEFAULTS, type PublicModules } from "./modules";

const sections: AdminNavSection[] = [
  { href: "/admin", label: "Painel", exact: true, permission: "clube.painel" },
  { href: "/admin/enrollments", label: "Inscrições", permission: "clube.pedidos_inscricao" },
  { href: "/admin/atletas", label: "Atletas", permission: "clube.atletas", moduleKey: "payments" },
  { href: "/admin/socios", label: "Sócios", permission: "clube.socios", moduleKey: "membership" },
  {
    href: "/admin/pagamentos",
    label: "Pagamentos",
    permission: "clube.pagamentos",
    moduleAny: ["payments", "membership"],
  },
  {
    href: "/admin/planos",
    label: "Planos",
    permission: "clube.planos",
    moduleAny: ["plans", "membership"],
  },
  {
    href: "/admin/assistente",
    label: "Assistente",
    permission: "clube.assistente",
    moduleKey: "admin_assistant",
  },
  { href: "/admin/modulos", label: "Módulos", permission: "sistema.modulos" },
];

function mods(partial: Partial<PublicModules>): PublicModules {
  return { ...PUBLIC_MODULE_DEFAULTS, ...partial };
}

describe("filterAdminSections", () => {
  it("hides billing links from EDITOR even when modules are enabled", () => {
    const visible = filterAdminSections(
      sections,
      "EDITOR",
      mods({ payments: true, membership: true }),
    );
    expect(visible.map((s) => s.href)).toEqual([]);
  });

  it("shows Atletas only when payments is enabled for ADMIN", () => {
    const withPayments = filterAdminSections(
      sections,
      "ADMIN",
      mods({ payments: true, membership: false }),
    ).map((s) => s.href);
    expect(withPayments).toContain("/admin/atletas");
    expect(withPayments).toContain("/admin/pagamentos");
    expect(withPayments).toContain("/admin");
    expect(withPayments).not.toContain("/admin/planos");
    expect(withPayments).not.toContain("/admin/socios");
  });

  it("shows Sócios only when membership is enabled", () => {
    const hrefs = filterAdminSections(
      sections,
      "ADMIN",
      mods({ payments: false, membership: true }),
    ).map((s) => s.href);
    expect(hrefs).toContain("/admin/socios");
    expect(hrefs).not.toContain("/admin/atletas");
    expect(hrefs).toContain("/admin/pagamentos");
  });

  it("hides Planos/Pagamentos when both billing modules are off", () => {
    const hrefs = filterAdminSections(
      sections,
      "ADMIN",
      mods({ payments: false, membership: false }),
    ).map((s) => s.href);
    expect(hrefs).not.toContain("/admin/planos");
    expect(hrefs).not.toContain("/admin/pagamentos");
    expect(hrefs).toContain("/admin/enrollments");
  });

  it("limits Módulos to SUPER_ADMIN", () => {
    expect(
      filterAdminSections(sections, "ADMIN", mods({})).some((s) => s.href === "/admin/modulos"),
    ).toBe(false);
    expect(
      filterAdminSections(sections, "PRESIDENT", mods({})).some((s) => s.href === "/admin/modulos"),
    ).toBe(false);
    expect(
      filterAdminSections(sections, "SUPER_ADMIN", mods({})).some(
        (s) => s.href === "/admin/modulos",
      ),
    ).toBe(true);
  });

  it("shows Assistente for ADMIN but not EDITOR when admin_assistant is enabled", () => {
    expect(
      filterAdminSections(sections, "EDITOR", mods({ admin_assistant: true })).some(
        (s) => s.href === "/admin/assistente",
      ),
    ).toBe(false);
    expect(
      filterAdminSections(sections, "NONE", mods({ admin_assistant: true })).some(
        (s) => s.href === "/admin/assistente",
      ),
    ).toBe(false);
    expect(
      filterAdminSections(sections, "ADMIN", mods({ admin_assistant: false })).some(
        (s) => s.href === "/admin/assistente",
      ),
    ).toBe(false);
    expect(
      filterAdminSections(sections, "ADMIN", mods({ admin_assistant: true })).some(
        (s) => s.href === "/admin/assistente",
      ),
    ).toBe(true);
  });
});

describe("canSeeBillingNav", () => {
  it("requires admin role and at least one billing module", () => {
    expect(canSeeBillingNav("ADMIN", { payments: true, membership: false })).toBe(true);
    expect(canSeeBillingNav("PRESIDENT", { payments: true, membership: false })).toBe(true);
    expect(canSeeBillingNav("SUPER_ADMIN", { payments: false, membership: true })).toBe(true);
    expect(canSeeBillingNav("EDITOR", { payments: true, membership: true })).toBe(false);
    expect(canSeeBillingNav("ADMIN", { payments: false, membership: false })).toBe(false);
  });
});

describe("grouped admin sidebar", () => {
  const allOn = Object.fromEntries(
    Object.keys(PUBLIC_MODULE_DEFAULTS).map((k) => [k, true]),
  ) as PublicModules;

  it("SUPER_ADMIN with every module on sees the three groups in order", () => {
    const groups = groupAdminSections(filterAdminSections(ADMIN_SECTIONS, "SUPER_ADMIN", allOn));
    expect(groups.map((g) => g.label)).toEqual(["Gestão do clube", "Site e conteúdos", "Sistema"]);
    expect(groups[0].items.map((s) => s.label)).toEqual([
      "Painel",
      "Estatísticas",
      "Atletas",
      "Inscritos",
      "Sócios",
      "Pagamentos",
      "Planos",
      "Pedidos de inscrição",
      "Assistente",
      "Graduações",
    ]);
    expect(groups[2].items.map((s) => s.label)).toEqual([
      "Definições",
      "Traduções",
      "Menu",
      "Emails",
      "Segurança",
      "Módulos",
      "Utilizadores",
    ]);
  });

  it("ADMIN and PRESIDENT see Utilizadores but not Módulos or Traduções", () => {
    for (const role of ["ADMIN", "PRESIDENT"] as const) {
      const hrefs = filterAdminSections(ADMIN_SECTIONS, role, allOn).map((s) => s.href);
      expect(hrefs).toContain("/admin/utilizadores");
      expect(hrefs).not.toContain("/admin/modulos");
      expect(hrefs).not.toContain("/admin/traducoes");
    }
    const users = ADMIN_SECTIONS.find((s) => s.href === "/admin/utilizadores");
    expect(users).toMatchObject({ group: "system", icon: "users", permission: "sistema.utilizadores" });
  });

  it("keeps every route exactly once", () => {
    const hrefs = ADMIN_SECTIONS.map((s) => s.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(hrefs).toHaveLength(31);
  });

  it("«Inscritos» is for ADMIN with payments on; the requests page is «Pedidos de inscrição»", () => {
    const inscritos = ADMIN_SECTIONS.find((s) => s.href === "/admin/inscritos");
    expect(inscritos).toMatchObject({ group: "club", permission: "clube.inscritos", moduleKey: "payments" });
    const visible = (role: "ADMIN" | "EDITOR" | "NONE", payments: boolean) =>
      filterAdminSections(ADMIN_SECTIONS, role, { ...allOn, payments }).some(
        (s) => s.href === "/admin/inscritos",
      );
    expect(visible("ADMIN", true)).toBe(true);
    expect(visible("ADMIN", false)).toBe(false);
    expect(visible("EDITOR", true)).toBe(false);
    expect(visible("NONE", true)).toBe(false);
    expect(ADMIN_SECTIONS.find((s) => s.href === "/admin/enrollments")?.label).toBe("Pedidos de inscrição");
    expect(ADMIN_SECTIONS.some((s) => s.label === "Inscrições")).toBe(false);
  });

  it("an EDITOR only sees Site e conteúdos (no club or system)", () => {
    const groups = groupAdminSections(filterAdminSections(ADMIN_SECTIONS, "EDITOR", allOn));
    expect(groups.map((g) => g.key)).toEqual(["site"]);
    const labels = groups.flatMap((g) => g.items.map((s) => s.label));
    expect(labels).not.toContain("Pagamentos");
    expect(labels).not.toContain("Módulos");
    expect(labels).not.toContain("Segurança");
    expect(labels).not.toContain("Utilizadores");
    expect(labels).not.toContain("Assistente");
    expect(labels).not.toContain("Traduções");
  });

  it("active state respects path boundaries", () => {
    expect(isAdminNavActive({ href: "/admin", exact: true }, "/admin/atletas")).toBe(false);
    expect(isAdminNavActive({ href: "/admin/atletas" }, "/admin/atletas")).toBe(true);
    expect(isAdminNavActive({ href: "/admin/posts" }, "/admin/posts/novo")).toBe(true);
    expect(isAdminNavActive({ href: "/admin/faq" }, "/admin/faqx")).toBe(false);
  });
});
describe("Associação sub-menu", () => {
  const allOn = Object.fromEntries(
    Object.keys(PUBLIC_MODULE_DEFAULTS).map((k) => [k, true]),
  ) as PublicModules;

  it("groups Eventos and Ementa under Associação, each behind its own module", () => {
    const events = ADMIN_SECTIONS.find((s) => s.href === "/admin/associacao");
    const menu = ADMIN_SECTIONS.find((s) => s.href === "/admin/associacao/ementa");
    expect(events).toMatchObject({ label: "Eventos", parentLabel: "Associação", moduleKey: "association", permission: "site.associacao" });
    expect(menu).toMatchObject({ label: "Ementa", parentLabel: "Associação", moduleKey: "association_menu", permission: "site.associacao" });
    const site = groupAdminSections(filterAdminSections(ADMIN_SECTIONS, "EDITOR", allOn))[0];
    const parent = adminNavBlocks(site.items).find((b) => b.kind === "parent");
    expect(parent).toMatchObject({ kind: "parent", label: "Associação" });
    expect(parent?.kind === "parent" ? parent.items.map((s) => s.label) : []).toEqual(["Eventos", "Ementa"]);
  });

  it("shows only the sub-module that is on", () => {
    const hrefs = filterAdminSections(ADMIN_SECTIONS, "EDITOR", { ...allOn, association: false }).map((s) => s.href);
    expect(hrefs).toContain("/admin/associacao/ementa");
    expect(hrefs).not.toContain("/admin/associacao");
  });

  it("marks only the current sub-page active", () => {
    const events = ADMIN_SECTIONS.find((s) => s.href === "/admin/associacao")!;
    const menu = ADMIN_SECTIONS.find((s) => s.href === "/admin/associacao/ementa")!;
    expect(isAdminNavActive(events, "/admin/associacao/ementa")).toBe(false);
    expect(isAdminNavActive(menu, "/admin/associacao/ementa")).toBe(true);
    expect(isAdminNavActive(events, "/admin/associacao")).toBe(true);
  });

  it("titles a sub-page with its parent and keeps plain items as they are", () => {
    expect(adminNavTitle({ label: "Ementa", parentLabel: "Associação" })).toBe("Associação · Ementa");
    expect(adminNavTitle({ label: "Galeria" })).toBe("Galeria");
    const blocks = adminNavBlocks([
      { href: "/a", label: "A", permission: "site.home" },
      { href: "/b", label: "B", parentLabel: "P", permission: "site.home" },
      { href: "/c", label: "C", parentLabel: "P", permission: "site.home" },
      { href: "/d", label: "D", parentLabel: "Q", permission: "site.home" },
    ]);
    expect(blocks.map((b) => (b.kind === "item" ? b.item.label : `${b.label}:${b.items.length}`))).toEqual(["A", "P:2", "Q:1"]);
  });
});
