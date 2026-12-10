import type { PublicModules } from "@/lib/modules";
import { MODULE_PATHS } from "@/lib/modules";

/** Leaf link in the public header / footer. */
export type PublicNavLeaf = {
  href: string;
  /** Key into UI_COPY.nav (or group labels). */
  labelKey: string;
  /** Module that must be on for this link to show. */
  moduleKey?: keyof PublicModules;
};

export type PublicNavGroup = {
  id: string;
  labelKey: string;
  children: PublicNavLeaf[];
};

export type PublicNavItem =
  | ({ kind: "link" } & PublicNavLeaf)
  | ({ kind: "group" } & PublicNavGroup);

/**
 * Which content-backed pages actually have something to show. `false` hides the link;
 * `undefined` (unknown, e.g. the API was unreachable) keeps it visible.
 */
export type NavContentFlags = {
  coaches?: boolean;
  fighters?: boolean;
  sponsors?: boolean;
  posts?: boolean;
  events?: boolean;
  gallery?: boolean;
  history?: boolean;
  graduacoes?: boolean;
};

/** Nav paths whose page is empty without content, and the flag that says so. */
export const CONTENT_PATH_KEYS: Record<string, keyof NavContentFlags> = {
  "/coaches": "coaches",
  "/lutadores": "fighters",
  "/patrocinadores": "sponsors",
  "/noticias": "posts",
  "/eventos": "events",
  "/galeria": "gallery",
  "/historia": "history",
  "/graduacoes": "graduacoes",
};

/**
 * Canonical public IA. CMS navigationLinks are no longer the primary source —
 * this tree drives header dropdowns and footer columns.
 *
 * Associação is a top-level item (not under O Clube). O Clube order:
 * História → Coaches → Lutadores → Patrocinadores.
 */
export const PUBLIC_NAV_TREE: PublicNavItem[] = [
  { kind: "link", href: "/", labelKey: "/" },
  {
    kind: "group",
    id: "clube",
    labelKey: "group.clube",
    children: [
      { href: "/historia", labelKey: "/historia", moduleKey: "history" },
      { href: "/coaches", labelKey: "/coaches" },
      { href: "/lutadores", labelKey: "/lutadores" },
      { href: "/graduacoes", labelKey: "/graduacoes" },
      { href: "/patrocinadores", labelKey: "/patrocinadores", moduleKey: "sponsors" },
    ],
  },
  { kind: "link", href: "/modalidades", labelKey: "/modalidades" },
  { kind: "link", href: "/horarios", labelKey: "/horarios" },
  {
    kind: "group",
    id: "novidades",
    labelKey: "group.novidades",
    children: [
      { href: "/noticias", labelKey: "/noticias", moduleKey: "news" },
      { href: "/eventos", labelKey: "/eventos", moduleKey: "events" },
      { href: "/galeria", labelKey: "/galeria", moduleKey: "gallery" },
    ],
  },
  { kind: "link", href: "/associacao", labelKey: "/associacao", moduleKey: "association" },
  { kind: "link", href: "/contactos", labelKey: "/contactos" },
];

export type ResolvedNavLink = { href: string; labelKey: string };

export type ResolvedNavItem =
  | { kind: "link"; href: string; labelKey: string }
  | { kind: "group"; id: string; labelKey: string; children: ResolvedNavLink[] };

function leafVisible(leaf: PublicNavLeaf, modules: PublicModules, content?: NavContentFlags): boolean {
  if (leaf.moduleKey && !modules[leaf.moduleKey]) return false;
  const pathModule = MODULE_PATHS[leaf.href];
  if (pathModule && !modules[pathModule]) return false;
  const contentKey = CONTENT_PATH_KEYS[leaf.href];
  if (contentKey && content?.[contentKey] === false) return false;
  return true;
}

function resolveLeaves(
  leaves: PublicNavLeaf[],
  modules: PublicModules,
  content?: NavContentFlags,
): ResolvedNavLink[] {
  return leaves
    .filter((l) => leafVisible(l, modules, content))
    .map((l) => ({ href: l.href, labelKey: l.labelKey }));
}

/**
 * Apply module flags and content emptiness:
 * - hide disabled leaves and leaves whose page has no content
 * - drop empty groups
 * - collapse single-child groups into a direct link
 */
export function resolvePublicNav(modules: PublicModules, content?: NavContentFlags): ResolvedNavItem[] {
  const out: ResolvedNavItem[] = [];
  for (const item of PUBLIC_NAV_TREE) {
    if (item.kind === "link") {
      if (!leafVisible(item, modules, content)) continue;
      out.push({ kind: "link", href: item.href, labelKey: item.labelKey });
      continue;
    }
    const children = resolveLeaves(item.children, modules, content);
    if (children.length === 0) continue;
    if (children.length === 1) {
      out.push({ kind: "link", href: children[0].href, labelKey: children[0].labelKey });
      continue;
    }
    out.push({ kind: "group", id: item.id, labelKey: item.labelKey, children });
  }
  return out;
}

/** Footer columns reuse the same visibility rules. */
export type FooterColumn = {
  id: string;
  labelKey: string;
  links: ResolvedNavLink[];
};

/** Footer "O Clube": História, Coaches, Lutadores (+ Associação as own leaf when on). */
const FOOTER_CLUBE_HREFS = ["/historia", "/coaches", "/lutadores"] as const;

/** Footer "Treinar": modalidades, horários, inscrição → contactos. */
const FOOTER_TREINAR_LEAVES: PublicNavLeaf[] = [
  { href: "/modalidades", labelKey: "/modalidades" },
  { href: "/horarios", labelKey: "/horarios" },
  { href: "/contactos", labelKey: "inscricao" },
];

function treeGroup(id: string): PublicNavGroup {
  const group = PUBLIC_NAV_TREE.find(
    (item): item is { kind: "group" } & PublicNavGroup => item.kind === "group" && item.id === id,
  );
  if (!group) throw new Error(`Unknown nav group: ${id}`);
  return group;
}

/**
 * Public footer link columns: O Clube, Treinar, Novidades. Associação sits under
 * O Clube when the module is on. Same visibility rules as the header.
 */
export function resolveFooterColumns(modules: PublicModules, content?: NavContentFlags): FooterColumn[] {
  const clube = treeGroup("clube");
  const novidades = treeGroup("novidades");
  const clubeLeaves = clube.children.filter((leaf) =>
    (FOOTER_CLUBE_HREFS as readonly string[]).includes(leaf.href),
  );
  const associacaoLeaf = PUBLIC_NAV_TREE.find(
    (item): item is { kind: "link" } & PublicNavLeaf =>
      item.kind === "link" && item.href === "/associacao",
  );
  const clubeWithAssoc = associacaoLeaf
    ? [...clubeLeaves, associacaoLeaf]
    : clubeLeaves;

  const columns: FooterColumn[] = [
    {
      id: clube.id,
      labelKey: clube.labelKey,
      links: resolveLeaves(clubeWithAssoc, modules, content),
    },
    {
      id: "treinar",
      labelKey: "group.treinar",
      links: resolveLeaves(FOOTER_TREINAR_LEAVES, modules, content),
    },
    {
      id: novidades.id,
      labelKey: novidades.labelKey,
      links: resolveLeaves(novidades.children, modules, content),
    },
  ];

  return columns.filter((c) => c.links.length > 0);
}

export function pathIsActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function groupIsActive(pathname: string, children: ResolvedNavLink[]): boolean {
  return children.some((c) => pathIsActive(pathname, c.href));
}
