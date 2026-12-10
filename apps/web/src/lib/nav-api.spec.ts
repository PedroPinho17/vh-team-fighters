import { afterEach, describe, expect, it, vi } from "vitest";

const { publicGet } = vi.hoisted(() => ({ publicGet: vi.fn() }));
vi.mock("@/lib/api", () => ({ publicGet }));

import { PUBLIC_MODULE_DEFAULTS } from "./modules";
import {
  fromResolvedNav,
  collectPublicNavPaths,
  getPublicNav,
  isExternalHref,
  isSafeNavHref,
  linkIsActive,
  linksHaveActive,
  navPathOf,
  opensInNewTab,
  parseApiNav,
  resolvedPublicNavPaths,
  toHeaderNav,
  type ApiNavNode,
} from "./nav-api";
import { resolvePublicNav } from "./public-nav";

const node = (id: string, extra: Partial<ApiNavNode> = {}): ApiNavNode => ({
  id,
  key: id,
  label: id.toUpperCase(),
  href: `/${id}`,
  openInNewTab: false,
  children: [],
  ...extra,
});

afterEach(() => publicGet.mockReset());

describe("href helpers", () => {
  it("accepts site paths and http(s) URLs only", () => {
    for (const ok of ["/", "/historia", "/x?y=1#z", "https://example.com", "http://a.pt/b"]) {
      expect(isSafeNavHref(ok), ok).toBe(true);
    }
    for (const bad of ["", "//evil.example", "javascript:alert(1)", "mailto:a@b.pt", "faq", "/a b", "/a\\b", null, 3]) {
      expect(isSafeNavHref(bad), String(bad)).toBe(false);
    }
  });

  it("opens external links and flagged items in a new tab", () => {
    expect(isExternalHref("https://x.pt")).toBe(true);
    expect(isExternalHref("/x")).toBe(false);
    expect(opensInNewTab({ href: "/x", openInNewTab: false })).toBe(false);
    expect(opensInNewTab({ href: "/x", openInNewTab: true })).toBe(true);
    expect(opensInNewTab({ href: "https://x.pt", openInNewTab: false })).toBe(true);
  });

  it("marks only internal links as active, ignoring query and hash", () => {
    expect(navPathOf("/eventos?x=1#a")).toBe("/eventos");
    expect(navPathOf("https://x.pt/eventos")).toBeNull();
    expect(linkIsActive("/eventos/3", "/eventos?x=1")).toBe(true);
    expect(linkIsActive("/", "/")).toBe(true);
    expect(linkIsActive("/eventos", "/")).toBe(false);
    expect(linkIsActive("/eventos", "https://x.pt/eventos")).toBe(false);
    expect(linksHaveActive("/galeria", [{ href: "/noticias" }, { href: "/galeria" }])).toBe(true);
    expect(linksHaveActive("/x", [])).toBe(false);
  });
});

describe("parseApiNav", () => {
  it("rejects anything that is not a list", () => {
    expect(parseApiNav(null)).toBeNull();
    expect(parseApiNav({ items: [] })).toBeNull();
    expect(parseApiNav("x")).toBeNull();
  });

  it("keeps valid nodes, drops malformed ones and unsafe links", () => {
    const parsed = parseApiNav([
      { id: "a", key: "a", label: " A ", href: "/a", openInNewTab: true, children: [{ id: "b", label: "B", href: "javascript:x", children: "no" }] },
      { id: "", label: "no id" },
      { id: "c", label: "   " },
      null,
      "text",
    ]);
    expect(parsed).toEqual([
      {
        id: "a",
        key: "a",
        label: "A",
        href: "/a",
        openInNewTab: true,
        children: [{ id: "b", key: "b", label: "B", href: null, openInNewTab: false, children: [] }],
      },
    ]);
  });

  it("accepts an empty list (an admin may hide everything)", () => {
    expect(parseApiNav([])).toEqual([]);
  });
});

describe("collectPublicNavPaths / resolvedPublicNavPaths", () => {
  it("collects internal paths from the API tree", () => {
    const paths = collectPublicNavPaths([
      node("home", { href: "/", children: [node("lutadores", { href: "/lutadores" })] }),
    ]);
    expect(paths.has("/")).toBe(true);
    expect(paths.has("/lutadores")).toBe(true);
  });

  it("derives fallback paths from the built-in IA", () => {
    const paths = resolvedPublicNavPaths({ ...PUBLIC_MODULE_DEFAULTS, association: true });
    expect(paths.has("/lutadores")).toBe(true);
    expect(paths.has("/coaches")).toBe(true);
  });
});

describe("getPublicNav", () => {
  it("fetches /api/public/nav and validates it", async () => {
    publicGet.mockResolvedValue([{ id: "a", key: "a", label: "A", href: "/a", openInNewTab: false, children: [] }]);
    expect(await getPublicNav()).toHaveLength(1);
    expect(publicGet).toHaveBeenCalledWith("/api/public/nav");
  });

  it("returns null when the API fails or answers with something else", async () => {
    publicGet.mockRejectedValueOnce(new Error("down"));
    expect(await getPublicNav()).toBeNull();
    publicGet.mockResolvedValueOnce({ message: "oops" });
    expect(await getPublicNav()).toBeNull();
  });
});

describe("toHeaderNav", () => {
  it("renders links and groups in order", () => {
    const items = toHeaderNav([
      node("home", { href: "/" }),
      node("club", {
        href: null,
        label: "O Clube",
        children: [node("history", { label: "História" }), node("coaches")],
      }),
      node("ext", { href: "https://example.com", openInNewTab: true }),
    ]);
    expect(items.map((i) => i.kind)).toEqual(["link", "group", "link"]);
    const group = items[1];
    expect(group.kind === "group" && group.label).toBe("O Clube");
    expect(group.kind === "group" && group.children.map((c) => c.label)).toEqual(["História", "COACHES"]);
    expect(items[2]).toMatchObject({ kind: "link", href: "https://example.com", openInNewTab: true });
  });

  it("drops parents without link or children, and links to nothing", () => {
    expect(toHeaderNav([node("p", { href: null }), node("q", { href: null, children: [node("c", { href: null })] })])).toEqual([]);
  });

  it("collapses a group with one link into that link", () => {
    const items = toHeaderNav([node("g", { href: null, label: "Grupo", children: [node("only", { label: "Único" })] })]);
    expect(items).toEqual([{ kind: "link", id: "only", href: "/only", label: "Único", openInNewTab: false }]);
  });

  it("lists a parent that links somewhere as the first entry of its dropdown", () => {
    const [group] = toHeaderNav([node("p", { href: "/p", label: "P", children: [node("c")] })]);
    expect(group.kind).toBe("group");
    expect(group.kind === "group" && group.children.map((c) => c.href)).toEqual(["/p", "/c"]);
    const [link] = toHeaderNav([node("p", { href: "/p", children: [] })]);
    expect(link).toMatchObject({ kind: "link", href: "/p" });
  });

  it("flattens deeper levels into the dropdown", () => {
    const [group] = toHeaderNav([
      node("p", { href: null, children: [node("c", { children: [node("gc")] }), node("d")] }),
    ]);
    expect(group.kind === "group" && group.children.map((c) => c.href)).toEqual(["/c", "/gc", "/d"]);
  });
});

describe("fromResolvedNav (fallback to PUBLIC_NAV_TREE)", () => {
  it("keeps the built-in IA with labels from the i18n copy", () => {
    const resolved = resolvePublicNav({ ...PUBLIC_MODULE_DEFAULTS, association: true, sponsors: true });
    const items = fromResolvedNav(resolved, (key) => `L:${key}`);
    expect(items.map((i) => (i.kind === "group" ? i.id : i.href))).toEqual([
      "/",
      "clube",
      "/modalidades",
      "/horarios",
      "novidades",
      "/associacao",
      "/contactos",
    ]);
    const clube = items[1];
    expect(clube.kind === "group" && clube.label).toBe("L:group.clube");
    expect(clube.kind === "group" && clube.children.map((c) => c.href)).toEqual([
      "/historia",
      "/coaches",
      "/lutadores",
      "/graduacoes",
      "/patrocinadores",
    ]);
    expect(items.every((i) => (i.kind === "link" ? !i.openInNewTab : true))).toBe(true);
  });
});
