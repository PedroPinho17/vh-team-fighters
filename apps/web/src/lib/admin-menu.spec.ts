import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/admin-api";
import { routeApiErrors } from "@/hooks/use-field-errors";
import {
  EMPTY_MENU_FORM,
  MENU_API_FIELDS,
  menuFieldErrors,
  buildMenuDeleteConfirm,
  buildMenuPayload,
  flattenMenu,
  formFromNode,
  hiddenHint,
  menuItemSummary,
  moveWithinSiblings,
  parentOptions,
  suggestKey,
  validateMenuForm,
  type AdminNavNode,
} from "./admin-menu";

const node = (id: string, extra: Partial<AdminNavNode> = {}): AdminNavNode => ({
  id,
  key: id,
  parentId: null,
  href: `/${id}`,
  label: id.toUpperCase(),
  sortOrder: 0,
  visible: true,
  openInNewTab: false,
  publicHiddenReason: null,
  children: [],
  ...extra,
});

const tree: AdminNavNode[] = [
  node("a"),
  node("b", {
    href: null,
    children: [node("b1", { parentId: "b" }), node("b2", { parentId: "b" }), node("b3", { parentId: "b" })],
  }),
  node("c"),
];

describe("flattenMenu", () => {
  it("lists parents before their children with depth and sibling context", () => {
    const rows = flattenMenu(tree);
    expect(rows.map((r) => `${r.depth}:${r.node.id}`)).toEqual(["0:a", "0:b", "1:b1", "1:b2", "1:b3", "0:c"]);
    const b2 = rows.find((r) => r.node.id === "b2");
    expect(b2?.index).toBe(1);
    expect(b2?.siblings.map((s) => s.id)).toEqual(["b1", "b2", "b3"]);
  });
});

describe("moveWithinSiblings", () => {
  it("swaps with the neighbour and renumbers every sibling", () => {
    const siblings = tree[1].children;
    expect(moveWithinSiblings(siblings, "b2", -1)).toEqual([
      { id: "b2", parentId: "b", sortOrder: 0 },
      { id: "b1", parentId: "b", sortOrder: 1 },
      { id: "b3", parentId: "b", sortOrder: 2 },
    ]);
    expect(moveWithinSiblings(tree, "a", 1)).toEqual([
      { id: "b", parentId: null, sortOrder: 0 },
      { id: "a", parentId: null, sortOrder: 1 },
      { id: "c", parentId: null, sortOrder: 2 },
    ]);
  });

  it("returns null at the edges and for unknown ids", () => {
    expect(moveWithinSiblings(tree, "a", -1)).toBeNull();
    expect(moveWithinSiblings(tree, "c", 1)).toBeNull();
    expect(moveWithinSiblings(tree, "zzz", 1)).toBeNull();
  });
});

describe("menu form", () => {
  const valid = { ...EMPTY_MENU_FORM, label: "FAQ", key: "faq", href: "/faq" };

  it("validates label, key and link", () => {
    expect(validateMenuForm(valid)).toBeNull();
    expect(validateMenuForm({ ...valid, href: "" })).toBeNull();
    expect(validateMenuForm({ ...valid, href: "https://example.com" })).toBeNull();
    expect(validateMenuForm({ ...valid, label: "  " })).toMatch(/nome/);
    expect(validateMenuForm({ ...valid, label: "x".repeat(121) })).toMatch(/120/);
    expect(validateMenuForm({ ...valid, key: "" })).toMatch(/chave/);
    expect(validateMenuForm({ ...valid, key: "Bad Key" })).toMatch(/minúsculas/);
    expect(validateMenuForm({ ...valid, key: "a".repeat(65) })).toMatch(/64/);
    expect(validateMenuForm({ ...valid, href: "javascript:alert(1)" })).toMatch(/começar por/);
    expect(validateMenuForm({ ...valid, href: "faq" })).toMatch(/começar por/);
  });

  it("puts each problem under its own field, in form order", () => {
    expect(menuFieldErrors(valid)).toEqual({});
    const errors = menuFieldErrors({ ...valid, label: " ", key: "Bad Key", href: "javascript:x" });
    expect(Object.keys(errors)).toEqual(["label", "key", "href"]);
    expect(errors.label).toBe("Indica o nome do item.");
    expect(errors.key).toMatch(/minúsculas/);
    expect(errors.href).toMatch(/começar por/);
  });

  it("routes API messages to the key, link and parent fields", () => {
    const messages = [
      "Já existe um item de menu com esta chave.",
      "href tem de ser um URL http(s) ou um caminho do site começado por /.",
      "O menu só suporta dois níveis (item e subitens).",
      "Outro erro.",
    ];
    const routed = routeApiErrors(new ApiError(400, "x", { message: messages }), MENU_API_FIELDS, "Falhou.");
    expect(routed.fields).toEqual({ key: messages[0], href: messages[1], parentId: messages[2] });
    expect(routed.form).toBe("Outro erro.");
  });

  it("builds the request body, sending null for an empty link or parent", () => {
    expect(buildMenuPayload({ ...valid, label: " FAQ ", href: " ", openInNewTab: true })).toEqual({
      label: "FAQ",
      key: "faq",
      href: null,
      parentId: null,
      openInNewTab: true,
      visible: true,
    });
    expect(buildMenuPayload({ ...valid, parentId: "b" }).parentId).toBe("b");
  });

  it("round-trips a node into the form", () => {
    expect(formFromNode(node("b", { href: null, parentId: "x", openInNewTab: true, visible: false }))).toEqual({
      label: "B",
      key: "b",
      href: "",
      parentId: "x",
      openInNewTab: true,
      visible: false,
    });
  });

  it("suggests a stable ASCII key from a label", () => {
    expect(suggestKey("Notícias & Eventos!")).toBe("noticias_eventos");
    expect(suggestKey("  Associação ")).toBe("associacao");
    expect(suggestKey("---")).toBe("");
    expect(suggestKey("x".repeat(100))).toHaveLength(64);
  });
});

describe("parentOptions", () => {
  it("offers the other top-level items", () => {
    expect(parentOptions(tree, null).map((o) => o.id)).toEqual(["a", "b", "c"]);
    expect(parentOptions(tree, tree[0]).map((o) => o.id)).toEqual(["b", "c"]);
  });

  it("offers nothing for an item that has children (it must stay top-level)", () => {
    expect(parentOptions(tree, tree[1])).toEqual([]);
  });
});

describe("delete confirm and summary", () => {
  it("names the item and mentions blocking children", () => {
    expect(buildMenuDeleteConfirm({ label: "FAQ", children: [] })).toBe("Apagar «FAQ»? Esta ação é permanente.");
    expect(buildMenuDeleteConfirm({ label: "O Clube", children: [node("x")] })).toContain("subitens");
    expect(buildMenuDeleteConfirm({ label: " ", children: [] })).toContain("este item do menu");
  });

  it("summarises link, key and flags", () => {
    expect(menuItemSummary(node("a"))).toBe("/a · chave: a");
    expect(menuItemSummary(node("b", { href: null, openInNewTab: true, visible: false }))).toBe(
      "sem ligação (agrupa subitens) · chave: b · novo separador · oculto",
    );
  });
});

describe("hiddenHint", () => {
  it("is null for items shown on the site", () => {
    expect(hiddenHint(node("a"))).toBeNull();
  });

  it("links history and modules to their admin screens", () => {
    expect(hiddenHint(node("history", { publicHiddenReason: "history_empty" }))).toMatchObject({
      href: "/admin/historia",
      text: expect.stringContaining("História"),
    });
    expect(hiddenHint(node("events", { publicHiddenReason: "module_disabled" }))).toMatchObject({
      href: "/admin/modulos",
      text: expect.stringContaining("módulo"),
    });
  });

  it("points empty content to the screen that fills it, by key or by link", () => {
    expect(hiddenHint(node("coaches", { publicHiddenReason: "content_empty" }))?.href).toBe("/admin/people");
    expect(hiddenHint(node("news", { publicHiddenReason: "content_empty" }))?.href).toBe("/admin/posts");
    expect(hiddenHint(node("custom", { href: "/galeria", publicHiddenReason: "content_empty" }))?.href).toBe(
      "/admin/gallery",
    );
    expect(hiddenHint(node("sponsors", { publicHiddenReason: "content_empty" }))?.href).toBe(
      "/admin/patrocinadores",
    );
    expect(hiddenHint(node("other", { href: "/x", publicHiddenReason: "content_empty" }))?.href).toBe("/admin");
  });
});
