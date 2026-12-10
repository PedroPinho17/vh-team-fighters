import type { ModuleFlagKey, NavSeedRow } from "@vh/database";

/** Why an otherwise visible item is not shown on the public site (admin hint). */
export type NavHiddenReason =
  | "history_empty"
  | "module_disabled"
  | "content_empty"
  | "page_draft";

/** Public menu node: only what the header needs. */
export type PublicNavNode = {
  id: string;
  key: string;
  label: string;
  href: string | null;
  openInNewTab: boolean;
  children: PublicNavNode[];
};

/** Minimal row shape shared by the NavItem entity and the seed fallback. */
export type NavRow = Pick<NavSeedRow, "id" | "key" | "parentId" | "href" | "label" | "sortOrder"> & {
  visible?: boolean;
  openInNewTab?: boolean;
};

/** Content that can be empty (the page then has nothing to show). */
export type NavContentKey =
  | "coaches"
  | "fighters"
  | "sponsors"
  | "posts"
  | "events"
  | "gallery"
  | "history"
  | "graduacoes";

/** Item keys that belong to a module (stable ids from the seed). */
const MODULE_BY_KEY: Record<string, ModuleFlagKey> = {
  history: "history",
  sponsors: "sponsors",
  news: "news",
  events: "events",
  gallery: "gallery",
  association: "association",
};

/** Same paths as MODULE_PATHS in apps/web/src/lib/modules.ts. */
const MODULE_BY_HREF: Record<string, ModuleFlagKey> = {
  "/eventos": "events",
  "/noticias": "news",
  "/galeria": "gallery",
  "/associacao": "association",
  "/patrocinadores": "sponsors",
  "/historia": "history",
};

const CONTENT_BY_KEY: Record<string, NavContentKey> = {
  coaches: "coaches",
  fighters: "fighters",
  sponsors: "sponsors",
  news: "posts",
  events: "events",
  gallery: "gallery",
  history: "history",
  graduacoes: "graduacoes",
};

/** Same paths as CONTENT_PATH_KEYS in apps/web/src/lib/public-nav.ts. */
const CONTENT_BY_HREF: Record<string, NavContentKey> = {
  "/coaches": "coaches",
  "/lutadores": "fighters",
  "/patrocinadores": "sponsors",
  "/noticias": "posts",
  "/eventos": "events",
  "/galeria": "gallery",
  "/historia": "history",
  "/graduacoes": "graduacoes",
};

/** Path without query string / hash / trailing slash, for matching against the maps. */
function pathOf(href: string | null): string | null {
  if (!href || !href.startsWith("/")) return null;
  const path = href.split(/[?#]/)[0].replace(/\/+$/, "");
  return path || "/";
}

export function moduleKeysOf(node: { key: string; href: string | null }): ModuleFlagKey[] {
  const keys = new Set<ModuleFlagKey>();
  const byKey = MODULE_BY_KEY[node.key];
  if (byKey) keys.add(byKey);
  const path = pathOf(node.href);
  const byHref = path ? MODULE_BY_HREF[path] : undefined;
  if (byHref) keys.add(byHref);
  return [...keys];
}

export function contentKeyOf(node: { key: string; href: string | null }): NavContentKey | null {
  const path = pathOf(node.href);
  return (path ? CONTENT_BY_HREF[path] : undefined) ?? CONTENT_BY_KEY[node.key] ?? null;
}

function compareRows(a: Pick<NavRow, "sortOrder" | "label">, b: Pick<NavRow, "sortOrder" | "label">) {
  return a.sortOrder - b.sortOrder || a.label.localeCompare(b.label, "pt");
}

/**
 * Nests rows by `parentId`, siblings ordered by sortOrder. A row whose parent is missing
 * or not in `rows` (hidden / dangling) is dropped together with its subtree.
 */
export function buildTree<T extends NavRow, N>(rows: readonly T[], toNode: (row: T, children: N[]) => N): N[] {
  return buildTreeInternal(rows, toNode, { includeDetachedTopLevel: false });
}

export function buildTreeInternal<T extends NavRow, N>(
  rows: readonly T[],
  toNode: (row: T, children: N[]) => N,
  options: { includeDetachedTopLevel: boolean },
): N[] {
  const byParent = new Map<string | null, T[]>();
  for (const row of rows) {
    const list = byParent.get(row.parentId) ?? [];
    list.push(row);
    byParent.set(row.parentId, list);
  }
  const visited = new Set<string>();
  const walk = (parentId: string | null, seen: Set<string>): N[] =>
    (byParent.get(parentId) ?? [])
      .slice()
      .sort(compareRows)
      .filter((row) => !seen.has(row.id) && !visited.has(row.id))
      .map((row) => {
        visited.add(row.id);
        return toNode(row, walk(row.id, new Set(seen).add(row.id)));
      });

  const roots = walk(null, new Set());
  if (!options.includeDetachedTopLevel) return roots;

  const detached = rows
    .slice()
    .sort(compareRows)
    .filter((row) => !visited.has(row.id))
    .map((row) => {
      visited.add(row.id);
      return toNode(row, walk(row.id, new Set([row.id])));
    });
  return [...roots, ...detached];
}

/** Public tree of the visible rows (a hidden parent hides its children). */
export function buildPublicTree(rows: readonly NavRow[]): PublicNavNode[] {
  const visible = rows.filter((row) => row.visible !== false);
  return buildTree<NavRow, PublicNavNode>(visible, (row, children) => ({
    id: row.id,
    key: row.key,
    label: row.label,
    href: row.href ?? null,
    openInNewTab: row.openInNewTab === true,
    children,
  }));
}

/** What is known about modules and content when filtering; unknown means "keep". */
export type NavFilterContext = {
  modules: Partial<Record<ModuleFlagKey, boolean>>;
  /** `true` = the content is known to be empty. */
  empty: Partial<Record<NavContentKey, boolean>>;
  /** Paths like "/minha-pagina" for CustomPage rows still in DRAFT. */
  draftPagePaths?: ReadonlySet<string>;
};

export function hiddenReasonOf(
  node: { key: string; href: string | null },
  ctx: NavFilterContext,
): NavHiddenReason | null {
  if (moduleKeysOf(node).some((key) => ctx.modules[key] === false)) return "module_disabled";
  const path = pathOf(node.href);
  if (path && ctx.draftPagePaths?.has(path)) return "page_draft";
  const content = contentKeyOf(node);
  if (content && ctx.empty[content] === true) {
    return content === "history" ? "history_empty" : "content_empty";
  }
  return null;
}

/**
 * Drops items hidden by a disabled module or empty content, then parents left without
 * a link and without children. A parent that has an href itself stays as a plain link.
 */
export function filterPublicTree(nodes: readonly PublicNavNode[], ctx: NavFilterContext): PublicNavNode[] {
  const out: PublicNavNode[] = [];
  for (const node of nodes) {
    if (hiddenReasonOf(node, ctx)) continue;
    const children = filterPublicTree(node.children, ctx);
    if (!node.href && children.length === 0) continue;
    out.push({ ...node, children });
  }
  return out;
}

/** Highest level reached by the rows (roots are level 1); Infinity when a cycle exists. */
export function maxDepth(rows: ReadonlyArray<Pick<NavRow, "id" | "parentId">>): number {
  const parentOf = new Map(rows.map((row) => [row.id, row.parentId]));
  let max = 0;
  for (const row of rows) {
    let depth = 1;
    let cursor = row.parentId;
    const seen = new Set<string>([row.id]);
    while (cursor) {
      if (seen.has(cursor)) return Number.POSITIVE_INFINITY;
      seen.add(cursor);
      depth += 1;
      cursor = parentOf.get(cursor) ?? null;
    }
    max = Math.max(max, depth);
  }
  return max;
}

/** True when making `parentId` the parent of `id` would create a cycle. */
export function wouldCreateCycle(
  rows: ReadonlyArray<Pick<NavRow, "id" | "parentId">>,
  id: string,
  parentId: string | null,
): boolean {
  if (!parentId) return false;
  const parentOf = new Map(rows.map((row) => [row.id, row.parentId]));
  const seen = new Set<string>();
  let cursor: string | null = parentId;
  while (cursor) {
    if (cursor === id || seen.has(cursor)) return true;
    seen.add(cursor);
    cursor = parentOf.get(cursor) ?? null;
  }
  return false;
}
