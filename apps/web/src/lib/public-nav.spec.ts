import { describe, expect, it } from "vitest";
import { PUBLIC_MODULE_DEFAULTS, type PublicModules } from "./modules";
import {
  groupIsActive,
  pathIsActive,
  resolveFooterColumns,
  resolvePublicNav,
} from "./public-nav";

function modules(patch: Partial<PublicModules> = {}): PublicModules {
  return { ...PUBLIC_MODULE_DEFAULTS, ...patch };
}

describe("resolvePublicNav", () => {
  it("keeps top-level structure with module-gated children filtered", () => {
    const items = resolvePublicNav(modules());
    const ids = items.map((i) => (i.kind === "group" ? i.id : i.href));
    expect(ids).toContain("/");
    expect(ids).toContain("clube");
    expect(ids).toContain("/modalidades");
    expect(ids).toContain("/horarios");
    expect(ids).toContain("novidades");
    expect(ids).toContain("/contactos");

    const clube = items.find((i) => i.kind === "group" && i.id === "clube");
    expect(clube?.kind).toBe("group");
    if (clube?.kind === "group") {
      const hrefs = clube.children.map((c) => c.href);
      expect(hrefs).toContain("/historia");
      expect(hrefs).toContain("/coaches");
      expect(hrefs).toContain("/lutadores");
      expect(hrefs).not.toContain("/associacao");
      expect(hrefs).not.toContain("/patrocinadores");
    }
  });

  it("hides a whole group when every child module is off", () => {
    const items = resolvePublicNav(
      modules({ news: false, events: false, gallery: false }),
    );
    expect(items.some((i) => i.kind === "group" && i.id === "novidades")).toBe(false);
    expect(items.some((i) => i.kind === "link" && i.href === "/noticias")).toBe(false);
  });

  it("collapses a single-child group into a direct link", () => {
    const items = resolvePublicNav(
      modules({ news: true, events: false, gallery: false }),
    );
    expect(items.some((i) => i.kind === "group" && i.id === "novidades")).toBe(false);
    const news = items.find((i) => i.kind === "link" && i.href === "/noticias");
    expect(news).toBeTruthy();
  });

  it("hides história when history module is off", () => {
    const items = resolvePublicNav(modules({ history: false }));
    const clube = items.find((i) => i.kind === "group" && i.id === "clube");
    expect(clube?.kind).toBe("group");
    if (clube?.kind === "group") {
      expect(clube.children.some((c) => c.href === "/historia")).toBe(false);
    }
  });
});

describe("resolveFooterColumns", () => {
  it("omits empty columns and respects module flags", () => {
    const cols = resolveFooterColumns(
      modules({ news: false, events: false, gallery: false, association: true }),
    );
    expect(cols.some((c) => c.id === "novidades")).toBe(false);
    const clube = cols.find((c) => c.id === "clube");
    expect(clube?.links.some((l) => l.href === "/associacao")).toBe(true);
  });
});

describe("pathIsActive / groupIsActive", () => {
  it("matches nested paths and groups", () => {
    expect(pathIsActive("/noticias/foo", "/noticias")).toBe(true);
    expect(pathIsActive("/", "/")).toBe(true);
    expect(pathIsActive("/horarios", "/")).toBe(false);
    expect(
      groupIsActive("/eventos/1", [
        { href: "/noticias", labelKey: "/noticias" },
        { href: "/eventos", labelKey: "/eventos" },
      ]),
    ).toBe(true);
  });
});
