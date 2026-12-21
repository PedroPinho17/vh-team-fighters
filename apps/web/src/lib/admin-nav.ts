import { can, type PermissionArea } from "@vh/shared";
import { isAdminOrAbove, type AppRole } from "@/lib/roles";
import type { PublicModules } from "@/lib/modules";

export type AdminNavGroup = "club" | "site" | "system";

/** Sidebar groups, in display order, with their pt-PT headings. */
export const ADMIN_NAV_GROUPS: ReadonlyArray<{ key: AdminNavGroup; label: string }> = [
  { key: "club", label: "Gestão do clube" },
  { key: "site", label: "Site e conteúdos" },
  { key: "system", label: "Sistema" },
];

export type AdminNavSection = {
  href: string;
  group?: AdminNavGroup;
  label: string;
  exact?: boolean;
  permission: PermissionArea;
  moduleKey?: keyof PublicModules;
  moduleAny?: (keyof PublicModules)[];
  /**
   * Heading of a sub-menu (e.g. «Associação»): consecutive items with the same parent are shown
   * indented under it in the sidebar, and as «Associação · Ementa» in titles and search.
   */
  parentLabel?: string;
};

/** Full name of a section: «Associação · Ementa» for sub-menu items, else the label. */
export function adminNavTitle(section: Pick<AdminNavSection, "label" | "parentLabel">): string {
  return section.parentLabel ? `${section.parentLabel} · ${section.label}` : section.label;
}

export type AdminNavBlock<T extends AdminNavSection> =
  | { kind: "item"; item: T }
  | { kind: "parent"; label: string; items: T[] };

/** Splits a group's items into plain items and sub-menus (consecutive items sharing a parent). */
export function adminNavBlocks<T extends AdminNavSection>(items: readonly T[]): Array<AdminNavBlock<T>> {
  const blocks: Array<AdminNavBlock<T>> = [];
  for (const item of items) {
    const last = blocks.at(-1);
    if (!item.parentLabel) blocks.push({ kind: "item", item });
    else if (last?.kind === "parent" && last.label === item.parentLabel) last.items.push(item);
    else blocks.push({ kind: "parent", label: item.parentLabel, items: [item] });
  }
  return blocks;
}

/** Shared nav visibility rules for sidebar + unit tests. */
export function filterAdminSections<T extends AdminNavSection>(
  items: T[],
  role: AppRole,
  modules: PublicModules,
): T[] {
  return items.filter((s) => {
    if (!can(role, s.permission)) return false;
    if (s.moduleKey && !modules[s.moduleKey]) return false;
    if (s.moduleAny && !s.moduleAny.some((key) => modules[key])) return false;
    return true;
  });
}

export function canSeeBillingNav(
  role: AppRole,
  modules: Pick<PublicModules, "payments" | "membership">,
): boolean {
  return isAdminOrAbove(role) && (modules.payments || modules.membership);
}

/**
 * Visible sections split into the sidebar groups (empty groups are dropped, so an
 * editor never sees an empty "Gestão do clube" heading). Ungrouped items go to "site".
 */
export function groupAdminSections<T extends AdminNavSection>(
  visible: T[],
): Array<{ key: AdminNavGroup; label: string; items: T[] }> {
  return ADMIN_NAV_GROUPS.map((g) => ({
    ...g,
    items: visible.filter((s) => (s.group ?? "site") === g.key),
  })).filter((g) => g.items.length > 0);
}

/** Active state: exact for the dashboard, prefix (on a path boundary) for the rest. */
export function isAdminNavActive(section: Pick<AdminNavSection, "href" | "exact">, pathname: string): boolean {
  if (section.exact) return pathname === section.href;
  return pathname === section.href || pathname.startsWith(`${section.href}/`);
}

export type AdminNavIcon =
  | "dashboard"
  | "stats"
  | "athletes"
  | "members"
  | "payments"
  | "plans"
  | "enrollments"
  | "registrations"
  | "assistant"
  | "graduations"
  | "home"
  | "pages"
  | "modalities"
  | "schedule"
  | "people"
  | "events"
  | "news"
  | "gallery"
  | "faq"
  | "association"
  | "associationMenu"
  | "sponsors"
  | "history"
  | "contact"
  | "settings"
  | "translations"
  | "security"
  | "modules"
  | "users"
  | "menu"
  | "emails";

/** Every backoffice section, in sidebar order (visibility still goes through filterAdminSections). */
export const ADMIN_SECTIONS: Array<AdminNavSection & { icon: AdminNavIcon }> = [
  { href: "/admin", label: "Painel", icon: "dashboard", group: "club", exact: true, permission: "clube.painel" },
  {
    href: "/admin/estatisticas",
    label: "Estatísticas",
    icon: "stats",
    group: "club",
    permission: "clube.estatisticas",
  },
  {
    href: "/admin/atletas",
    label: "Atletas",
    icon: "athletes",
    group: "club",
    permission: "clube.atletas",
    moduleKey: "payments",
  },
  {
    href: "/admin/inscritos",
    label: "Inscritos",
    icon: "registrations",
    group: "club",
    permission: "clube.inscritos",
    moduleKey: "payments",
  },
  {
    href: "/admin/socios",
    label: "Sócios",
    icon: "members",
    group: "club",
    permission: "clube.socios",
    moduleKey: "membership",
  },
  {
    href: "/admin/pagamentos",
    label: "Pagamentos",
    icon: "payments",
    group: "club",
    permission: "clube.pagamentos",
    moduleAny: ["payments", "membership"],
  },
  {
    href: "/admin/planos",
    label: "Planos",
    icon: "plans",
    group: "club",
    permission: "clube.planos",
    moduleAny: ["plans", "membership"],
  },
  {
    href: "/admin/enrollments",
    label: "Pedidos de inscrição",
    icon: "enrollments",
    group: "club",
    permission: "clube.pedidos_inscricao",
  },
  {
    href: "/admin/assistente",
    label: "Assistente",
    icon: "assistant",
    group: "club",
    permission: "clube.assistente",
    moduleKey: "admin_assistant",
  },
  {
    href: "/admin/graduacoes",
    label: "Graduações",
    icon: "graduations",
    group: "club",
    permission: "clube.graduacoes",
  },
  { href: "/admin/home", label: "Página inicial", icon: "home", group: "site", permission: "site.home" },
  {
    href: "/admin/historia",
    label: "História",
    icon: "history",
    group: "site",
    permission: "site.historia",
    moduleKey: "history",
  },
  { href: "/admin/paginas", label: "Páginas", icon: "pages", group: "site", permission: "site.paginas" },
  { href: "/admin/modalidades", label: "Modalidades", icon: "modalities", group: "site", permission: "site.modalidades" },
  { href: "/admin/schedule", label: "Horários", icon: "schedule", group: "site", permission: "site.horarios" },
  { href: "/admin/people", label: "Lutadores / Treinadores", icon: "people", group: "site", permission: "site.people" },
  { href: "/admin/events", label: "Eventos", icon: "events", group: "site", permission: "site.events" },
  { href: "/admin/posts", label: "Notícias", icon: "news", group: "site", permission: "site.posts" },
  { href: "/admin/gallery", label: "Galeria", icon: "gallery", group: "site", permission: "site.gallery" },
  {
    href: "/admin/faq",
    label: "Perguntas frequentes",
    icon: "faq",
    group: "site",
    permission: "site.faq",
    moduleKey: "faq",
  },
  {
    href: "/admin/associacao",
    label: "Eventos",
    parentLabel: "Associação",
    icon: "association",
    group: "site",
    // /admin/associacao/ementa is its sibling, not a page inside it.
    exact: true,
    permission: "site.associacao",
    moduleKey: "association",
  },
  {
    href: "/admin/associacao/ementa",
    label: "Ementa",
    parentLabel: "Associação",
    icon: "associationMenu",
    group: "site",
    permission: "site.associacao",
    moduleKey: "association_menu",
  },
  {
    href: "/admin/patrocinadores",
    label: "Patrocinadores",
    icon: "sponsors",
    group: "site",
    permission: "site.patrocinadores",
    moduleKey: "sponsors",
  },
  { href: "/admin/contact", label: "Contactos", icon: "contact", group: "site", permission: "site.contactos" },
  {
    href: "/admin/definicoes",
    label: "Definições",
    icon: "settings",
    group: "system",
    permission: "sistema.definicoes",
  },
  {
    href: "/admin/traducoes",
    label: "Traduções",
    icon: "translations",
    group: "system",
    permission: "sistema.traducoes",
  },
  { href: "/admin/menu", label: "Menu", icon: "menu", group: "system", permission: "sistema.menu" },
  { href: "/admin/emails", label: "Emails", icon: "emails", group: "system", permission: "sistema.emails" },
  { href: "/admin/security", label: "Segurança", icon: "security", group: "system", permission: "sistema.seguranca" },
  { href: "/admin/modulos", label: "Módulos", icon: "modules", group: "system", permission: "sistema.modulos" },
  {
    href: "/admin/utilizadores",
    label: "Utilizadores",
    icon: "users",
    group: "system",
    permission: "sistema.utilizadores",
  },
];