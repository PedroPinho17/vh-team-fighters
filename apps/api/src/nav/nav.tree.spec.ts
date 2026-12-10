import { describe, expect, it } from "vitest";
import { DEFAULT_NAV_SEED } from "@vh/database";
import {
  buildPublicTree,
  buildTree,
  contentKeyOf,
  filterPublicTree,
  hiddenReasonOf,
  maxDepth,
  moduleKeysOf,
  wouldCreateCycle,
  type NavFilterContext,
  type NavRow,
} from "./nav.tree";

const row = (partial: Partial<NavRow> & Pick<NavRow, "id">): NavRow => ({
  key: partial.id,
  parentId: null,
  href: `/${partial.id}`,
  label: partial.id,
  sortOrder: 0,
  ...partial,
});

const open: NavFilterContext = { modules: {}, empty: {} };

describe("buildPublicTree", () => {
  it("nests children and orders siblings by sortOrder, then label", () => {
    const tree = buildPublicTree([
      row({ id: "b", sortOrder: 1 }),
      row({ id: "a", sortOrder: 0, href: null }),
      row({ id: "a2", parentId: "a", sortOrder: 1, label: "Z" }),
      row({ id: "a1", parentId: "a", sortOrder: 1, label: "A" }),
      row({ id: "a0", parentId: "a", sortOrder: 0 }),
    ]);
    expect(tree.map((n) => n.id)).toEqual(["a", "b"]);
    expect(tree[0].children.map((n) => n.id)).toEqual(["a0", "a1", "a2"]);
    expect(tree[0].href).toBeNull();
    expect(tree[0].openInNewTab).toBe(false);
  });

  it("drops hidden rows with their subtree and dangling parents", () => {
    const tree = buildPublicTree([
      row({ id: "p", visible: false }),
      row({ id: "c", parentId: "p" }),
      row({ id: "x", parentId: "ghost" }),
      row({ id: "ok", openInNewTab: true }),
    ]);
    expect(tree.map((n) => n.id)).toEqual(["ok"]);
    expect(tree[0].openInNewTab).toBe(true);
  });

  it("does not loop on a cyclic parent chain", () => {
    expect(buildTree([row({ id: "a", parentId: "b" }), row({ id: "b", parentId: "a" })], (r) => r.id)).toEqual(
      [],
    );
  });

  it("builds the default seed with História first under O Clube", () => {
    const tree = buildPublicTree(DEFAULT_NAV_SEED);
    expect(tree.map((n) => n.key)).toEqual([
      "home",
      "club",
      "modalities",
      "schedule",
      "news_group",
      "association",
      "contact",
    ]);
    expect(tree[1].children.map((n) => n.key)).toEqual(["history", "coaches", "fighters", "sponsors"]);
    expect(tree[4].children.map((n) => n.href)).toEqual(["/noticias", "/eventos", "/galeria"]);
  });
});

describe("module and content mapping", () => {
  it("maps by stable key and by href (query, hash and trailing slash ignored)", () => {
    expect(moduleKeysOf({ key: "history", href: null })).toEqual(["history"]);
    expect(moduleKeysOf({ key: "custom", href: "/eventos/?x=1" })).toEqual(["events"]);
    expect(moduleKeysOf({ key: "news", href: "/noticias" })).toEqual(["news"]);
    expect(moduleKeysOf({ key: "custom", href: "https://x.pt/eventos" })).toEqual([]);
    expect(moduleKeysOf({ key: "home", href: "/" })).toEqual([]);
    expect(contentKeyOf({ key: "news", href: null })).toBe("posts");
    expect(contentKeyOf({ key: "custom", href: "/lutadores#top" })).toBe("fighters");
    expect(contentKeyOf({ key: "custom", href: "/modalidades" })).toBeNull();
    expect(contentKeyOf({ key: "graduacoes", href: "/graduacoes" })).toBe("graduacoes");
  });
});

describe("hiddenReasonOf / filterPublicTree", () => {
  it("reports module_disabled before emptiness", () => {
    const ctx: NavFilterContext = { modules: { history: false }, empty: { history: true } };
    expect(hiddenReasonOf({ key: "history", href: "/historia" }, ctx)).toBe("module_disabled");
    expect(hiddenReasonOf({ key: "history", href: "/historia" }, { modules: {}, empty: { history: true } })).toBe(
      "history_empty",
    );
    expect(hiddenReasonOf({ key: "coaches", href: "/coaches" }, { modules: {}, empty: { coaches: true } })).toBe(
      "content_empty",
    );
    expect(hiddenReasonOf({ key: "coaches", href: "/coaches" }, open)).toBeNull();
    expect(hiddenReasonOf({ key: "coaches", href: "/coaches" }, { modules: {}, empty: { coaches: false } })).toBeNull();
    expect(
      hiddenReasonOf(
        { key: "custom", href: "/equipa-junior" },
        { modules: {}, empty: {}, draftPagePaths: new Set(["/equipa-junior"]) },
      ),
    ).toBe("page_draft");
  });

  it("drops parents left without a link and children, keeps parents that link somewhere", () => {
    const tree = buildPublicTree(DEFAULT_NAV_SEED);
    const ctx: NavFilterContext = {
      modules: { news: false, events: false, gallery: false, history: false },
      empty: { coaches: true, fighters: true, sponsors: true },
    };
    const out = filterPublicTree(tree, ctx);
    expect(out.map((n) => n.key)).toEqual(["home", "modalities", "schedule", "association", "contact"]);

    const linked = filterPublicTree(
      [{ id: "p", key: "p", label: "P", href: "/p", openInNewTab: false, children: [] }],
      open,
    );
    expect(linked).toHaveLength(1);
    const emptyParent = filterPublicTree(
      [{ id: "p", key: "p", label: "P", href: null, openInNewTab: false, children: [] }],
      open,
    );
    expect(emptyParent).toEqual([]);
  });
});

describe("maxDepth / wouldCreateCycle", () => {
  it("measures the deepest chain and flags cycles as infinite", () => {
    expect(maxDepth([])).toBe(0);
    expect(maxDepth([{ id: "a", parentId: null }])).toBe(1);
    expect(
      maxDepth([
        { id: "a", parentId: null },
        { id: "b", parentId: "a" },
        { id: "c", parentId: "b" },
      ]),
    ).toBe(3);
    expect(
      maxDepth([
        { id: "a", parentId: "b" },
        { id: "b", parentId: "a" },
      ]),
    ).toBe(Number.POSITIVE_INFINITY);
  });

  it("detects self-parenting, descendants and existing loops", () => {
    const rows = [
      { id: "a", parentId: null },
      { id: "b", parentId: "a" },
      { id: "c", parentId: "b" },
    ];
    expect(wouldCreateCycle(rows, "a", null)).toBe(false);
    expect(wouldCreateCycle(rows, "a", "a")).toBe(true);
    expect(wouldCreateCycle(rows, "a", "c")).toBe(true);
    expect(wouldCreateCycle(rows, "c", "a")).toBe(false);
    expect(
      wouldCreateCycle(
        [
          { id: "x", parentId: "y" },
          { id: "y", parentId: "x" },
        ],
        "z",
        "x",
      ),
    ).toBe(true);
  });
});
