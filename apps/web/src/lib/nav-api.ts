import { publicGet } from "@/lib/api";
import type { PublicModules } from "@/lib/modules";
import {
  pathIsActive,
  resolvePublicNav,
  type NavContentFlags,
  type ResolvedNavItem,
} from "@/lib/public-nav";

/**
 * Public menu from the API (GET /api/public/nav): the CMS-managed tree, already filtered
 * for disabled modules and empty pages, labels already in the visitor's language.
 * PUBLIC_NAV_TREE (public-nav.ts) stays the fallback when the API cannot be reached.
 */
export type ApiNavNode = {
  id: string;
  key: string;
  label: string;
  href: string | null;
  openInNewTab: boolean;
  children: ApiNavNode[];
};

/** A link the header can render (desktop dropdown item or mobile row). */
export type HeaderLink = {
  id: string;
  href: string;
  label: string;
  openInNewTab: boolean;
};

export type HeaderNavItem =
  | ({ kind: "link" } & HeaderLink)
  | { kind: "group"; id: string; label: string; children: HeaderLink[] };

const MAX_DEPTH = 4;

/** Site path ("/x") or absolute http(s) URL; anything else (javascript:, //host, ...) is dropped. */
export function isSafeNavHref(href: unknown): href is string {
  if (typeof href !== "string" || href.length === 0) return false;
  if (/[\s\u0000-\u001f\u007f\\]/.test(href)) return false;
  if (href.startsWith("/")) return !href.startsWith("//");
  return /^https?:\/\/[^/]+/i.test(href);
}

export function isExternalHref(href: string): boolean {
  return /^https?:\/\//i.test(href);
}

/** External links and items flagged by the admin open in a new tab. */
export function opensInNewTab(link: Pick<HeaderLink, "href" | "openInNewTab">): boolean {
  return link.openInNewTab || isExternalHref(link.href);
}

/** Site path of an internal href (no query/hash) for "is this the current page" checks. */
export function navPathOf(href: string): string | null {
  if (!href.startsWith("/")) return null;
  return href.split(/[?#]/)[0] || "/";
}

/** Is `href` the current page (or a parent of it)? External links are never active. */
export function linkIsActive(pathname: string, href: string): boolean {
  const path = navPathOf(href);
  return path ? pathIsActive(pathname, path) : false;
}

export function linksHaveActive(pathname: string, links: ReadonlyArray<{ href: string }>): boolean {
  return links.some((link) => linkIsActive(pathname, link.href));
}

function parseNode(value: unknown, depth: number): ApiNavNode | null {
  if (!value || typeof value !== "object" || depth > MAX_DEPTH) return null;
  const node = value as Record<string, unknown>;
  if (typeof node.id !== "string" || !node.id || typeof node.label !== "string" || !node.label.trim()) return null;
  const children = Array.isArray(node.children)
    ? node.children
        .map((child) => parseNode(child, depth + 1))
        .filter((child): child is ApiNavNode => child !== null)
    : [];
  return {
    id: node.id,
    key: typeof node.key === "string" ? node.key : node.id,
    label: node.label.trim(),
    href: isSafeNavHref(node.href) ? node.href : null,
    openInNewTab: node.openInNewTab === true,
    children,
  };
}

/** Validates the response shape; `null` when it is not a menu tree (caller falls back). */
export function parseApiNav(raw: unknown): ApiNavNode[] | null {
  if (!Array.isArray(raw)) return null;
  return raw.map((node) => parseNode(node, 1)).filter((node): node is ApiNavNode => node !== null);
}

/** The API menu, or `null` when the request failed or the payload is not a menu. */
export async function getPublicNav(): Promise<ApiNavNode[] | null> {
  try {
    return parseApiNav(await publicGet<unknown>("/api/public/nav"));
  } catch {
    return null;
  }
}

/** Internal site paths linked from the CMS menu tree (already filtered for visibility). */
export function collectPublicNavPaths(nodes: readonly ApiNavNode[]): Set<string> {
  const paths = new Set<string>();
  const walk = (node: ApiNavNode) => {
    if (node.href?.startsWith("/")) {
      paths.add(navPathOf(node.href) ?? node.href);
    }
    node.children.forEach(walk);
  };
  nodes.forEach(walk);
  return paths;
}

/** Fallback paths from the built-in IA when the API menu is unavailable. */
export function resolvedPublicNavPaths(
  modules: PublicModules,
  content?: NavContentFlags,
): Set<string> {
  const paths = new Set<string>();
  for (const item of resolvePublicNav(modules, content)) {
    if (item.kind === "link") {
      paths.add(item.href);
    } else {
      for (const child of item.children) {
        paths.add(child.href);
      }
    }
  }
  return paths;
}

function leaf(node: ApiNavNode, href: string): HeaderLink {
  return { id: node.id, href, label: node.label, openInNewTab: node.openInNewTab };
}

/** Links below a node (nested levels are flattened: the header has one dropdown level). */
function linksBelow(node: ApiNavNode): HeaderLink[] {
  return node.children.flatMap((child) => {
    const own = child.href ? [leaf(child, child.href)] : [];
    return [...own, ...linksBelow(child)];
  });
}

/**
 * Header items from the API tree, with the same shape rules as resolvePublicNav():
 * a parent without link or children disappears, a group with a single link collapses
 * into that link, and a parent that links somewhere is listed first in its own dropdown.
 */
export function toHeaderNav(nodes: readonly ApiNavNode[]): HeaderNavItem[] {
  const out: HeaderNavItem[] = [];
  for (const node of nodes) {
    const children = linksBelow(node);
    if (children.length === 0) {
      if (node.href) out.push({ kind: "link", ...leaf(node, node.href) });
      continue;
    }
    const links = node.href ? [leaf(node, node.href), ...children] : children;
    if (links.length === 1) {
      out.push({ kind: "link", ...links[0] });
      continue;
    }
    out.push({ kind: "group", id: node.id, label: node.label, children: links });
  }
  return out;
}

/** The built-in tree (PUBLIC_NAV_TREE) as header items, labels from the i18n copy. */
export function fromResolvedNav(
  items: readonly ResolvedNavItem[],
  labelFor: (labelKey: string) => string,
): HeaderNavItem[] {
  return items.map((item): HeaderNavItem => {
    if (item.kind === "link") {
      return { kind: "link", id: item.href, href: item.href, label: labelFor(item.labelKey), openInNewTab: false };
    }
    return {
      kind: "group",
      id: item.id,
      label: labelFor(item.labelKey),
      children: item.children.map((child) => ({
        id: child.href,
        href: child.href,
        label: labelFor(child.labelKey),
        openInNewTab: false,
      })),
    };
  });
}
