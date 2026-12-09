import { isAdminOrAbove, isBackofficeRole, isSuperAdmin, type AppRole } from "@/lib/roles";
import type { PublicModules } from "@/lib/modules";

export type AdminNavGroup = "club" | "site" | "system";

/** Sidebar groups, in display order, with their pt-PT headings. */
export const ADMIN_NAV_GROUPS: ReadonlyArray<{ key: AdminNavGroup; label: string }> = [
  { key: "club", label: "Gestão do Clube" },
  { key: "site", label: "Site & Conteúdos" },
  { key: "system", label: "Sistema" },
];

export type AdminNavSection = {
  href: string;
  group?: AdminNavGroup;
  label: string;
  exact?: boolean;
  adminOnly?: boolean;
  /** Visible to EDITOR as well as ADMIN, still hidden from NONE. */
  editorOk?: boolean;
  superAdminOnly?: boolean;
  moduleKey?: keyof PublicModules;
  moduleAny?: (keyof PublicModules)[];
};

/** Shared nav visibility rules for sidebar + unit tests. */
export function filterAdminSections<T extends AdminNavSection>(
  items: T[],
  role: AppRole,
  modules: PublicModules,
): T[] {
  return items.filter((s) => {
    if (s.superAdminOnly && !isSuperAdmin(role)) return false;
    if (s.editorOk) {
      if (!isBackofficeRole(role)) return false;
    } else if (s.adminOnly && !isAdminOrAbove(role)) return false;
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
 * editor never sees an empty "Gestão do Clube" heading). Ungrouped items go to "site".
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
  | "athletes"
  | "members"
  | "payments"
  | "plans"
  | "enrollments"
  | "registrations"
  | "assistant"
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
  { href: "/admin", label: "Painel", icon: "dashboard", group: "club", exact: true },
  { href: "/admin/atletas", label: "Atletas", icon: "athletes", group: "club", adminOnly: true, moduleKey: "payments" },
  {
    href: "/admin/inscritos",
    label: "Inscritos",
    icon: "registrations",
    group: "club",
    adminOnly: true,
    moduleKey: "payments",
  },
  { href: "/admin/socios", label: "Sócios", icon: "members", group: "club", adminOnly: true, moduleKey: "membership" },
  {
    href: "/admin/pagamentos",
    label: "Pagamentos",
    icon: "payments",
    group: "club",
    adminOnly: true,
    moduleAny: ["payments", "membership"],
  },
  {
    href: "/admin/planos",
    label: "Planos",
    icon: "plans",
    group: "club",
    adminOnly: true,
    // Training plans need the optional «plans» module; quota plans come with «membership».
    moduleAny: ["plans", "membership"],
  },
  {
    href: "/admin/enrollments",
    label: "Pedidos de inscrição",
    icon: "enrollments",
    group: "club",
    adminOnly: true,
  },
  {
    href: "/admin/assistente",
    label: "Assistente",
    icon: "assistant",
    group: "club",
    editorOk: true,
    moduleKey: "admin_assistant",
  },
  { href: "/admin/home", label: "Página inicial", icon: "home", group: "site" },
  { href: "/admin/historia", label: "História", icon: "history", group: "site", moduleKey: "history" },
  { href: "/admin/paginas", label: "Páginas", icon: "pages", group: "site" },
  { href: "/admin/modalidades", label: "Modalidades", icon: "modalities", group: "site" },
  { href: "/admin/schedule", label: "Horários", icon: "schedule", group: "site" },
  { href: "/admin/people", label: "Lutadores / Treinadores", icon: "people", group: "site" },
  { href: "/admin/events", label: "Eventos", icon: "events", group: "site" },
  { href: "/admin/posts", label: "Notícias", icon: "news", group: "site" },
  { href: "/admin/gallery", label: "Galeria", icon: "gallery", group: "site" },
  { href: "/admin/faq", label: "Perguntas frequentes", icon: "faq", group: "site", moduleKey: "faq" },
  { href: "/admin/associacao", label: "Associação", icon: "association", group: "site", moduleKey: "association" },
  { href: "/admin/patrocinadores", label: "Patrocinadores", icon: "sponsors", group: "site", moduleKey: "sponsors" },
  { href: "/admin/contact", label: "Contactos", icon: "contact", group: "site" },
  { href: "/admin/definicoes", label: "Definições", icon: "settings", group: "system" },
  { href: "/admin/traducoes", label: "Traduções", icon: "translations", group: "system" },
  { href: "/admin/menu", label: "Menu", icon: "menu", group: "system", adminOnly: true },
  { href: "/admin/emails", label: "Emails", icon: "emails", group: "system", adminOnly: true },
  { href: "/admin/security", label: "Segurança", icon: "security", group: "system", adminOnly: true },
  { href: "/admin/modulos", label: "Módulos", icon: "modules", group: "system", superAdminOnly: true },
  { href: "/admin/utilizadores", label: "Utilizadores", icon: "users", group: "system", superAdminOnly: true },
];
