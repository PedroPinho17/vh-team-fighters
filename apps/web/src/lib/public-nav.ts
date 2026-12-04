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
 * Canonical public IA. CMS navigationLinks are no longer the primary source —
 * this tree drives header dropdowns and footer columns.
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
      { href: "/associacao", labelKey: "/associacao", moduleKey: "association" },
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
  { kind: "link", href: "/contactos", labelKey: "/contactos" },
];

export type ResolvedNavLink = { href: string; labelKey: string };

export type ResolvedNavItem =
  | { kind: "link"; href: string; labelKey: string }
  | { kind: "group"; id: string; labelKey: string; children: ResolvedNavLink[] };

function leafVisible(leaf: PublicNavLeaf, modules: PublicModules): boolean {
  if (leaf.moduleKey && !modules[leaf.moduleKey]) return false;
  const pathModule = MODULE_PATHS[leaf.href];
  if (pathModule && !modules[pathModule]) return false;
  return true;
}

/**
 * Apply module flags:
 * - hide disabled leaves
 * - drop empty groups
 * - collapse single-child groups into a direct link
 */
export function resolvePublicNav(modules: PublicModules): ResolvedNavItem[] {
  const out: ResolvedNavItem[] = [];
  for (const item of PUBLIC_NAV_TREE) {
    if (item.kind === "link") {
      if (!leafVisible(item, modules)) continue;
      out.push({ kind: "link", href: item.href, labelKey: item.labelKey });
      continue;
    }
    const children = item.children
      .filter((c) => leafVisible(c, modules))
      .map((c) => ({ href: c.href, labelKey: c.labelKey }));
    if (children.length === 0) continue;
    if (children.length === 1) {
      out.push({ kind: "link", href: children[0].href, labelKey: children[0].labelKey });
      continue;
    }
    out.push({
      kind: "group",
      id: item.id,
      labelKey: item.labelKey,
      children,
    });
  }
  return out;
}

/** Footer columns reuse the same visibility rules. */
export type FooterColumn = {
  id: string;
  labelKey: string;
  links: ResolvedNavLink[];
};

export function resolveFooterColumns(modules: PublicModules): FooterColumn[] {
  const columns: FooterColumn[] = [
    {
      id: "clube",
      labelKey: "group.clube",
      links: [
        { href: "/historia", labelKey: "/historia" },
        { href: "/coaches", labelKey: "/coaches" },
        { href: "/lutadores", labelKey: "/lutadores" },
        { href: "/associacao", labelKey: "/associacao" },
        { href: "/patrocinadores", labelKey: "/patrocinadores" },
      ].filter((l) =>
        leafVisible(
          {
            href: l.href,
            labelKey: l.labelKey,
            moduleKey:
              l.href === "/historia"
                ? "history"
                : l.href === "/associacao"
                  ? "association"
                  : l.href === "/patrocinadores"
                    ? "sponsors"
                    : undefined,
          },
          modules,
        ),
      ),
    },
    {
      id: "treinar",
      labelKey: "group.treinar",
      links: [
        { href: "/modalidades", labelKey: "/modalidades" },
        { href: "/horarios", labelKey: "/horarios" },
        { href: "/contactos", labelKey: "/contactos" },
      ],
    },
    {
      id: "novidades",
      labelKey: "group.novidades",
      links: [
        { href: "/noticias", labelKey: "/noticias" },
        { href: "/eventos", labelKey: "/eventos" },
        { href: "/galeria", labelKey: "/galeria" },
      ].filter((l) =>
        leafVisible(
          {
            href: l.href,
            labelKey: l.labelKey,
            moduleKey:
              l.href === "/noticias"
                ? "news"
                : l.href === "/eventos"
                  ? "events"
                  : l.href === "/galeria"
                    ? "gallery"
                    : undefined,
          },
          modules,
        ),
      ),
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
