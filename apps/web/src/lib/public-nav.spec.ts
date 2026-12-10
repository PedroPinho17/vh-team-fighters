import { describe, expect, it } from "vitest";
import { PUBLIC_MODULE_DEFAULTS, type PublicModules } from "./modules";
import {
  CONTENT_PATH_KEYS,
  groupIsActive,
  pathIsActive,
  resolveFooterColumns,
  resolvePublicNav,
} from "./public-nav";

function modules(patch: Partial<PublicModules> = {}): PublicModules {
  return { ...PUBLIC_MODULE_DEFAULTS, ...patch };
}

describe("resolvePublicNav", () => {
  it("keeps top-level structure with Associação outside O Clube", () => {
    const items = resolvePublicNav(modules({ association: true, sponsors: true }));
    const ids = items.map((i) => (i.kind === "group" ? i.id : i.href));
    expect(ids).toEqual([
      "/",
      "clube",
      "/modalidades",
      "/horarios",
      "novidades",
      "/associacao",
      "/contactos",
    ]);

    const clube = items.find((i) => i.kind === "group" && i.id === "clube");
    expect(clube?.kind).toBe("group");
    if (clube?.kind === "group") {
      expect(clube.children.map((c) => c.href)).toEqual([
        "/historia",
        "/coaches",
        "/lutadores",
        "/graduacoes",
        "/patrocinadores",
      ]);
    }
  });

  it("hides Associação when the association module is off", () => {
    const items = resolvePublicNav(modules({ association: false }));
    expect(items.some((i) => i.kind === "link" && i.href === "/associacao")).toBe(false);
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

function groupHrefs(items: ReturnType<typeof resolvePublicNav>, id: string): string[] | null {
  const group = items.find((i) => i.kind === "group" && i.id === id);
  return group?.kind === "group" ? group.children.map((c) => c.href) : null;
}

describe("resolvePublicNav with content flags", () => {
  it("treats unknown content as visible (back-compat)", () => {
    expect(resolvePublicNav(modules())).toEqual(resolvePublicNav(modules(), {}));
    expect(groupHrefs(resolvePublicNav(modules(), {}), "clube")).toContain("/coaches");
  });

  it("hides links whose content is explicitly empty", () => {
    const items = resolvePublicNav(modules({ sponsors: true }), {
      coaches: false,
      fighters: false,
      history: false,
      sponsors: false,
      graduacoes: false,
    });
    // Everything in "clube" is gone → no group, no collapsed link.
    expect(items.some((i) => i.kind === "group" && i.id === "clube")).toBe(false);
    for (const href of ["/coaches", "/lutadores", "/historia", "/graduacoes", "/patrocinadores"]) {
      expect(items.some((i) => i.kind === "link" && i.href === href)).toBe(false);
    }
  });

  it("keeps links whose content flag is true", () => {
    const hrefs = groupHrefs(
      resolvePublicNav(modules({ sponsors: true }), { coaches: true, fighters: false, sponsors: true }),
      "clube",
    );
    expect(hrefs).toContain("/coaches");
    expect(hrefs).toContain("/patrocinadores");
    expect(hrefs).not.toContain("/lutadores");
  });

  it("collapses a group to a direct link when content leaves a single child", () => {
    const items = resolvePublicNav(modules(), { posts: false, gallery: false });
    expect(items.some((i) => i.kind === "group" && i.id === "novidades")).toBe(false);
    expect(items.find((i) => i.kind === "link" && i.href === "/eventos")).toBeTruthy();
  });

  it("collapses to the one remaining child of clube", () => {
    const items = resolvePublicNav(modules(), {
      history: false,
      coaches: false,
      graduacoes: false,
    });
    expect(items.some((i) => i.kind === "group" && i.id === "clube")).toBe(false);
    expect(items.find((i) => i.kind === "link" && i.href === "/lutadores")).toBeTruthy();
  });

  it("hides the novidades group when posts, events and gallery are all empty", () => {
    const items = resolvePublicNav(modules(), { posts: false, events: false, gallery: false });
    expect(items.some((i) => i.kind === "group" && i.id === "novidades")).toBe(false);
    expect(items.some((i) => i.kind === "link" && ["/noticias", "/eventos", "/galeria"].includes(i.href))).toBe(
      false,
    );
  });

  it("module off still wins over content present", () => {
    const hrefs = groupHrefs(resolvePublicNav(modules({ history: false }), { history: true }), "clube");
    expect(hrefs).not.toContain("/historia");
  });

  it("never hides always-on pages", () => {
    const items = resolvePublicNav(modules(), {
      coaches: false,
      fighters: false,
      posts: false,
      events: false,
      gallery: false,
      history: false,
    });
    const hrefs = items.filter((i) => i.kind === "link").map((i) => (i.kind === "link" ? i.href : ""));
    expect(hrefs).toEqual(expect.arrayContaining(["/", "/modalidades", "/horarios", "/contactos"]));
  });

  it("maps every content flag to a path", () => {
    expect(CONTENT_PATH_KEYS).toEqual({
      "/coaches": "coaches",
      "/lutadores": "fighters",
      "/patrocinadores": "sponsors",
      "/noticias": "posts",
      "/eventos": "events",
      "/galeria": "gallery",
      "/historia": "history",
      "/graduacoes": "graduacoes",
    });
  });
});

describe("resolveFooterColumns", () => {
  it("omits empty columns and puts Associação under O Clube (never its own column)", () => {
    const cols = resolveFooterColumns(
      modules({ news: false, events: false, gallery: false, association: true }),
    );
    expect(cols.some((c) => c.id === "novidades")).toBe(false);
    expect(cols.some((c) => c.id === "associacao")).toBe(false);
    expect(cols.find((c) => c.id === "clube")?.links.map((l) => l.href)).toEqual([
      "/historia",
      "/coaches",
      "/lutadores",
      "/associacao",
    ]);
  });

  it("keeps the compact three-column footer (clube, treinar, novidades)", () => {
    const cols = resolveFooterColumns(modules({ association: true, sponsors: true }));
    expect(cols.map((c) => c.id)).toEqual(["clube", "treinar", "novidades"]);
    expect(cols.find((c) => c.id === "clube")?.links.map((l) => l.href)).toEqual([
      "/historia",
      "/coaches",
      "/lutadores",
      "/associacao",
    ]);
    expect(cols.find((c) => c.id === "treinar")?.links).toEqual([
      { href: "/modalidades", labelKey: "/modalidades" },
      { href: "/horarios", labelKey: "/horarios" },
      { href: "/contactos", labelKey: "inscricao" },
    ]);
    expect(cols.find((c) => c.id === "novidades")?.links.map((l) => l.href)).toEqual([
      "/noticias",
      "/eventos",
      "/galeria",
    ]);
    expect(cols.find((c) => c.id === "clube")?.labelKey).toBe("group.clube");
    expect(cols.find((c) => c.id === "treinar")?.labelKey).toBe("group.treinar");
  });

  it("hides links with empty content, same as the header", () => {
    const cols = resolveFooterColumns(modules(), {
      coaches: false,
      history: false,
      posts: false,
      gallery: false,
      graduacoes: false,
    });
    expect(cols.find((c) => c.id === "clube")?.links.map((l) => l.href)).toEqual(["/lutadores"]);
    expect(cols.find((c) => c.id === "novidades")?.links.map((l) => l.href)).toEqual(["/eventos"]);
  });

  it("drops a column entirely when all its content is empty (no collapse into a link)", () => {
    const cols = resolveFooterColumns(modules(), { posts: false, events: false, gallery: false });
    expect(cols.some((c) => c.id === "novidades")).toBe(false);
  });

  it("keeps a single-link column with its heading", () => {
    const cols = resolveFooterColumns(modules(), { posts: false, gallery: false });
    const novidades = cols.find((c) => c.id === "novidades");
    expect(novidades?.links).toEqual([{ href: "/eventos", labelKey: "/eventos" }]);
  });

  it("agrees with the header on which links exist", () => {
    const flags = { coaches: false, events: false, gallery: false };
    const mods = modules({ association: true });
    const headerHrefs = new Set(
      resolvePublicNav(mods, flags).flatMap((i) =>
        i.kind === "link" ? [i.href] : i.children.map((c) => c.href),
      ),
    );
    for (const col of resolveFooterColumns(mods, flags)) {
      for (const link of col.links) expect(headerHrefs.has(link.href)).toBe(true);
    }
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
