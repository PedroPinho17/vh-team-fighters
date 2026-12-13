import { buildDeleteConfirm } from "@/lib/admin-delete";
import { isSafeNavHref } from "@/lib/nav-api";

/** Why an item that is switched on is not shown on the public site (set by the API). */
export type NavHiddenReason = "history_empty" | "module_disabled" | "content_empty";

/** Node of GET /api/admin/nav. */
export type AdminNavNode = {
  id: string;
  key: string;
  parentId: string | null;
  href: string | null;
  label: string;
  sortOrder: number;
  visible: boolean;
  openInNewTab: boolean;
  publicHiddenReason: NavHiddenReason | null;
  children: AdminNavNode[];
};

export type ReorderItem = { id: string; parentId: string | null; sortOrder: number };

export const MENU_KEY_MAX = 64;
export const MENU_LABEL_MAX = 120;
const KEY_PATTERN = /^[a-z0-9][a-z0-9_-]*$/;

/** The menu has two levels: top-level items and their children. */
export const MENU_MAX_DEPTH = 2;

export type MenuFlatRow = {
  node: AdminNavNode;
  depth: number;
  siblings: AdminNavNode[];
  index: number;
};

/** Tree in display order (parents before their children) with sibling context. */
export function flattenMenu(tree: readonly AdminNavNode[], depth = 0): MenuFlatRow[] {
  return tree.flatMap((node, index) => [
    { node, depth, siblings: [...tree], index },
    ...flattenMenu(node.children, depth + 1),
  ]);
}

/**
 * New order after moving `id` one step among its siblings, as the body of
 * PUT /api/admin/nav/reorder (every sibling gets its index as sortOrder, so gaps and
 * duplicates in the stored values are repaired). `null` when it cannot move.
 */
export function moveWithinSiblings(
  siblings: readonly AdminNavNode[],
  id: string,
  direction: -1 | 1,
): ReorderItem[] | null {
  const from = siblings.findIndex((node) => node.id === id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= siblings.length) return null;
  const next = [...siblings];
  [next[from], next[to]] = [next[to], next[from]];
  return next.map((node, index) => ({ id: node.id, parentId: node.parentId, sortOrder: index }));
}

export type MenuForm = {
  label: string;
  key: string;
  href: string;
  parentId: string;
  openInNewTab: boolean;
  visible: boolean;
};

export const EMPTY_MENU_FORM: MenuForm = {
  label: "",
  key: "",
  href: "",
  parentId: "",
  openInNewTab: false,
  visible: true,
};

export function formFromNode(node: AdminNavNode): MenuForm {
  return {
    label: node.label,
    key: node.key,
    href: node.href ?? "",
    parentId: node.parentId ?? "",
    openInNewTab: node.openInNewTab,
    visible: node.visible,
  };
}

/** Stable key suggestion from a label: lowercase, ASCII, words joined by "_". */
export function suggestKey(label: string): string {
  return label
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, MENU_KEY_MAX);
}

/**
 * pt-PT error per field (label, key, href), in form order; empty when it can be sent.
 * Shown under each field with aria-invalid (docs/ux-checklist.md §2).
 */
export function menuFieldErrors(form: MenuForm): Record<string, string> {
  const errors: Record<string, string> = {};
  const label = form.label.trim();
  if (!label) errors.label = "Indica o nome do item.";
  else if (label.length > MENU_LABEL_MAX) {
    errors.label = `O nome pode ter no máximo ${MENU_LABEL_MAX} caracteres.`;
  }
  const key = form.key.trim();
  if (!key) errors.key = "Indica a chave do item.";
  else if (key.length > MENU_KEY_MAX) errors.key = `A chave pode ter no máximo ${MENU_KEY_MAX} caracteres.`;
  else if (!KEY_PATTERN.test(key)) errors.key = "A chave só pode ter minúsculas, números, «-» e «_».";
  const href = form.href.trim();
  if (href && !isSafeNavHref(href)) {
    errors.href = "A ligação tem de começar por / (página do site) ou http(s):// (site externo).";
  }
  return errors;
}

/** First pt-PT error of the form, or null when it can be sent. */
export function validateMenuForm(form: MenuForm): string | null {
  return Object.values(menuFieldErrors(form))[0] ?? null;
}

/** Menu API messages that belong to one field (the rest stay in the toast). */
export const MENU_API_FIELDS: ReadonlyArray<readonly [field: string, pattern: RegExp]> = [
  ["key", /chave/i],
  ["label", /nome do item/i],
  ["href", /^href |http\(s\)/i],
  ["parentId", /item pai|dois níveis|dentro de si/i],
];

/** Request body for POST / PATCH (an empty link becomes null: parent-only item). */
export function buildMenuPayload(form: MenuForm) {
  return {
    label: form.label.trim(),
    key: form.key.trim(),
    href: form.href.trim() || null,
    parentId: form.parentId || null,
    openInNewTab: form.openInNewTab,
    visible: form.visible,
  };
}

/** Where an item can be placed: the top level, or under another top-level item. */
export function parentOptions(
  tree: readonly AdminNavNode[],
  editing: AdminNavNode | null,
): Array<{ id: string; label: string }> {
  // An item that has children (or is being created at the top level by default) stays
  // top-level: moving it under another item would create a third level.
  if (editing && editing.children.length > 0) return [];
  return tree.filter((node) => node.id !== editing?.id).map((node) => ({ id: node.id, label: node.label }));
}

/** Delete confirm; mentions children that block the delete. */
export function buildMenuDeleteConfirm(node: Pick<AdminNavNode, "label" | "children">): string {
  const base = buildDeleteConfirm(node.label, "este item do menu");
  return node.children.length > 0
    ? `${base} Tem subitens: move-os ou apaga-os primeiro.`
    : base;
}

export type HiddenHint = { text: string; href: string; linkLabel: string };

const CONTENT_ADMIN: Record<string, { href: string; linkLabel: string }> = {
  coaches: { href: "/admin/people", linkLabel: "Abrir Lutadores / Treinadores" },
  fighters: { href: "/admin/people", linkLabel: "Abrir Lutadores / Treinadores" },
  news: { href: "/admin/posts", linkLabel: "Abrir Notícias" },
  events: { href: "/admin/events", linkLabel: "Abrir Eventos" },
  gallery: { href: "/admin/gallery", linkLabel: "Abrir Galeria" },
  sponsors: { href: "/admin/patrocinadores", linkLabel: "Abrir Patrocinadores" },
  graduacoes: { href: "/admin/graduacoes", linkLabel: "Abrir Graduações" },
};

const HREF_KEY: Record<string, string> = {
  "/coaches": "coaches",
  "/lutadores": "fighters",
  "/noticias": "news",
  "/eventos": "events",
  "/galeria": "gallery",
  "/patrocinadores": "sponsors",
  "/graduacoes": "graduacoes",
};

/** Explains why an item that is on is not shown publicly, with a link to fix it. */
export function hiddenHint(node: Pick<AdminNavNode, "publicHiddenReason" | "key" | "href">): HiddenHint | null {
  switch (node.publicHiddenReason) {
    case "history_empty":
      return {
        text: "Escondido no site: a página de História ainda não tem conteúdo.",
        href: "/admin/historia",
        linkLabel: "Editar História",
      };
    case "module_disabled":
      return {
        text: "Escondido no site: o módulo desta página está desativado.",
        href: "/admin/modulos",
        linkLabel: "Abrir Módulos",
      };
    case "content_empty": {
      const key = CONTENT_ADMIN[node.key] ? node.key : HREF_KEY[(node.href ?? "").split(/[?#]/)[0]];
      const target = key ? CONTENT_ADMIN[key] : undefined;
      return {
        text: "Escondido no site: a página ainda não tem conteúdo.",
        href: target?.href ?? "/admin",
        linkLabel: target?.linkLabel ?? "Abrir o painel",
      };
    }
    default:
      return null;
  }
}

/** One-line summary under an item's name. */
export function menuItemSummary(node: Pick<AdminNavNode, "key" | "href" | "openInNewTab" | "visible">): string {
  const parts = [node.href ? node.href : "sem ligação (agrupa subitens)", `chave: ${node.key}`];
  if (node.openInNewTab) parts.push("novo separador");
  if (!node.visible) parts.push("oculto");
  return parts.join(" · ");
}
