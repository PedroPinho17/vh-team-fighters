"use client";

import Link from "next/link";
import { useState } from "react";
import {
  BadgePercent,
  BarChart3,
  Bot,
  Building2,
  CalendarDays,
  ChevronDown,
  CircleHelp,
  ClipboardCheck,
  Contact,
  CreditCard,
  Dumbbell,
  ExternalLink,
  FileText,
  Files,
  Handshake,
  Home,
  IdCard,
  Images,
  Inbox,
  Languages,
  LayoutDashboard,
  ListTree,
  Lock,
  Download,
  LogOut,
  Mail,
  Medal,
  Newspaper,
  ScrollText,
  Search,
  Settings2,
  SlidersHorizontal,
  UserCog,
  Users,
  UtensilsCrossed,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { requestPwaInstall } from "@/lib/pwa/install-visibility";
import { useInstallCtaVisible } from "@/lib/pwa/use-install-cta";
import {
  adminNavBlocks,
  adminNavTitle,
  isAdminNavActive,
  type AdminNavGroup,
  type AdminNavIcon,
  type AdminNavSection,
} from "@/lib/admin-nav";

export const ADMIN_NAV_ICONS: Record<AdminNavIcon, typeof Home> = {
  dashboard: LayoutDashboard,
  stats: BarChart3,
  athletes: IdCard,
  members: BadgePercent,
  payments: Wallet,
  plans: CreditCard,
  enrollments: Inbox,
  registrations: ClipboardCheck,
  assistant: Bot,
  graduations: Medal,
  home: Home,
  pages: Files,
  modalities: Dumbbell,
  schedule: CalendarDays,
  people: Users,
  events: FileText,
  news: Newspaper,
  gallery: Images,
  faq: CircleHelp,
  association: Building2,
  associationMenu: UtensilsCrossed,
  sponsors: Handshake,
  history: ScrollText,
  contact: Contact,
  settings: Settings2,
  translations: Languages,
  security: Lock,
  modules: SlidersHorizontal,
  users: UserCog,
  menu: ListTree,
  emails: Mail,
};

export const ENROLLMENTS_HREF = "/admin/enrollments";

type Section = AdminNavSection & { icon: AdminNavIcon };
export type SidebarGroup = { key: AdminNavGroup; label: string; items: Section[] };

/** «Pedidos de inscrição (3 por tratar)»: the count read by screen readers too. */
export function navItemLabel(section: Pick<Section, "href" | "label">, pendingEnrollments: number): string {
  if (section.href === ENROLLMENTS_HREF && pendingEnrollments > 0) {
    return `${section.label} (${pendingEnrollments} por tratar)`;
  }
  return section.label;
}

type TooltipState = { text: string; top: number; left: number } | null;

/**
 * Label to the right of an icon-only item, on hover or keyboard focus. Fixed position (from the
 * item's box), so the sidebar's scroll area does not clip it.
 */
function useNavTooltip() {
  const [tip, setTip] = useState<TooltipState>(null);
  const show = (text: string) => (e: { currentTarget: HTMLElement }) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setTip({ text, top: rect.top + rect.height / 2, left: rect.right + 12 });
  };
  const hide = () => setTip(null);
  const bind = (text: string) => ({
    onMouseEnter: show(text),
    onFocus: show(text),
    onMouseLeave: hide,
    onBlur: hide,
  });
  const node = tip ? (
    <span
      role="tooltip"
      className="pointer-events-none fixed z-[60] -translate-y-1/2 whitespace-nowrap rounded-md border border-line-strong bg-ink px-2.5 py-1.5 text-xs font-semibold text-cream shadow-lg shadow-black/50"
      style={{ top: tip.top, left: tip.left }}
    >
      {tip.text}
    </span>
  ) : null;
  return { bind, node };
}

const ITEM_BASE =
  "relative flex items-center rounded-md text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";
const ITEM_ACTIVE =
  "bg-accent-soft font-semibold text-cream before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full before:bg-accent";
const ITEM_IDLE = "text-cream/75 hover:bg-white/5 hover:text-cream";

type NavProps = {
  groups: SidebarGroup[];
  pathname: string;
  pendingEnrollments: number;
  onNavigate?: () => void;
};

/** Icon-only rail (72 px): separators between groups, tooltips, a red dot for counters. */
export function CollapsedNav({ groups, pathname, pendingEnrollments, onNavigate }: NavProps) {
  const { bind, node } = useNavTooltip();
  return (
    <>
      {groups.map((group, gi) => (
        <div key={group.key}>
          {gi > 0 ? <hr className="mx-3 my-2 border-line" /> : null}
          <ul className="flex flex-col items-center gap-0.5" aria-label={group.label}>
            {group.items.map((s) => {
              const active = isAdminNavActive(s, pathname);
              const Icon = ADMIN_NAV_ICONS[s.icon];
              const label = navItemLabel({ href: s.href, label: adminNavTitle(s) }, pendingEnrollments);
              const dot = s.href === ENROLLMENTS_HREF && pendingEnrollments > 0;
              return (
                <li key={s.href}>
                  <Link
                    href={s.href}
                    onClick={onNavigate}
                    aria-label={label}
                    aria-current={active ? "page" : undefined}
                    className={cn(ITEM_BASE, "h-10 w-11 justify-center", active ? ITEM_ACTIVE : ITEM_IDLE)}
                    {...bind(adminNavTitle(s))}
                  >
                    <span className="relative">
                      <Icon className={cn("h-[18px] w-[18px]", active ? "text-accent-bright" : "text-muted")} aria-hidden />
                      {dot ? (
                        <span
                          aria-hidden
                          data-testid="nav-dot"
                          className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-accent ring-2 ring-panel"
                        />
                      ) : null}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {node}
    </>
  );
}

/** Full sidebar (280 px): each group folds; the count of pending requests next to its item. */
export function ExpandedNav({
  groups,
  pathname,
  pendingEnrollments,
  onNavigate,
  openGroups,
  onToggleGroup,
}: NavProps & { openGroups: Record<AdminNavGroup, boolean>; onToggleGroup: (key: AdminNavGroup) => void }) {
  return (
    <div className="space-y-2">
      {groups.map((group) => {
        const open = openGroups[group.key];
        const listId = `admin-nav-${group.key}`;
        return (
          <div key={group.key}>
            <button
              type="button"
              aria-expanded={open}
              aria-controls={listId}
              onClick={() => onToggleGroup(group.key)}
              className="flex min-h-9 w-full items-center justify-between rounded-md px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted transition hover:text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {group.label}
              <ChevronDown className={cn("h-4 w-4 transition-transform", open ? "rotate-180" : "")} aria-hidden />
            </button>
            {open ? (
              <ul id={listId} className="mb-3 mt-1 space-y-0.5">
                {adminNavBlocks(group.items).map((block) => {
                  if (block.kind === "item") {
                    return (
                      <ExpandedNavItem
                        key={block.item.href}
                        section={block.item}
                        pathname={pathname}
                        pendingEnrollments={pendingEnrollments}
                        onNavigate={onNavigate}
                      />
                    );
                  }
                  const ParentIcon = ADMIN_NAV_ICONS[block.items[0].icon];
                  const parentActive = block.items.some((s) => isAdminNavActive(s, pathname));
                  const subId = `${listId}-${block.label}`;
                  return (
                    <li key={`parent-${block.label}`}>
                      <span
                        id={subId}
                        className={cn(
                          "flex min-h-11 items-center gap-3 px-3 text-sm lg:pointer-fine:min-h-9",
                          parentActive ? "font-semibold text-cream" : "text-cream/75",
                        )}
                      >
                        <ParentIcon className={cn("h-4 w-4 shrink-0", parentActive ? "text-accent-bright" : "text-muted")} aria-hidden />
                        {block.label}
                      </span>
                      <ul aria-labelledby={subId} className="ml-5 space-y-0.5 border-l border-line-strong pl-2">
                        {block.items.map((s) => (
                          <ExpandedNavItem
                            key={s.href}
                            section={s}
                            pathname={pathname}
                            pendingEnrollments={pendingEnrollments}
                            onNavigate={onNavigate}
                            nested
                          />
                        ))}
                      </ul>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

/** One link of the full sidebar; `nested` = inside a sub-menu (no icon, indented). */
function ExpandedNavItem({
  section: s,
  pathname,
  pendingEnrollments,
  onNavigate,
  nested = false,
}: {
  section: Section;
  pathname: string;
  pendingEnrollments: number;
  onNavigate?: () => void;
  nested?: boolean;
}) {
  const active = isAdminNavActive(s, pathname);
  const Icon = ADMIN_NAV_ICONS[s.icon];
  const count = s.href === ENROLLMENTS_HREF ? pendingEnrollments : 0;
  return (
    <li>
      <Link
        href={s.href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={cn(ITEM_BASE, "min-h-11 gap-3 px-3 lg:pointer-fine:min-h-9", active ? ITEM_ACTIVE : ITEM_IDLE)}
      >
        {nested ? null : (
          <Icon className={cn("h-4 w-4 shrink-0", active ? "text-accent-bright" : "text-muted")} aria-hidden />
        )}
        <span className="min-w-0 flex-1 truncate">{s.label}</span>
        {count > 0 ? (
          <span
            className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-[11px] font-bold text-white"
            aria-label={`${count} por tratar`}
            data-testid="nav-count"
          >
            {count}
          </span>
        ) : null}
      </Link>
    </li>
  );
}

const FOOTER_ITEM = "flex min-h-11 items-center gap-3 rounded-md px-3 text-sm text-cream/75 hover:bg-white/5 hover:text-cream lg:pointer-fine:min-h-9";

/** «Procurar… Ctrl K»: opens the command palette. */
export function SidebarSearchButton({ collapsed, onOpen }: { collapsed: boolean; onOpen: () => void }) {
  const { bind, node } = useNavTooltip();
  if (collapsed) {
    return (
      <>
        <button
          type="button"
          onClick={onOpen}
          aria-label="Procurar página (Ctrl K)"
          aria-haspopup="dialog"
          className={cn(ITEM_BASE, ITEM_IDLE, "mx-auto h-10 w-11 justify-center")}
          {...bind("Procurar… Ctrl K")}
        >
          <Search className="h-[18px] w-[18px] text-muted" aria-hidden />
        </button>
        {node}
      </>
    );
  }
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      aria-keyshortcuts="Control+K"
      className="flex h-11 w-full items-center gap-2 rounded-lg border border-line-strong bg-ink px-3 text-sm text-muted transition hover:border-cream/30 hover:text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <Search className="h-4 w-4" aria-hidden />
      <span className="flex-1 text-left">Procurar…</span>
      <kbd className="rounded border border-line-strong px-1.5 py-0.5 font-sans text-[11px] text-muted">Ctrl K</kbd>
    </button>
  );
}

/** «Sair» in red: ends the session, apart from the navigation. */
const SIGN_OUT_ITEM = "text-accent-bright hover:bg-accent-soft hover:text-accent-bright";

/** Footer: «Ver site», «Perfil», «Instalar aplicação» (not in the installed app) and «Sair» in red. */
export function SidebarFooter({
  collapsed,
  profileHref,
  profileActive,
  onSignOut,
  onNavigate,
}: {
  collapsed: boolean;
  profileHref: string;
  profileActive: boolean;
  onSignOut: () => void;
  onNavigate?: () => void;
}) {
  const { bind, node } = useNavTooltip();
  const installVisible = useInstallCtaVisible();
  const install = () => {
    onNavigate?.();
    requestPwaInstall();
  };
  if (collapsed) {
    return (
      <div className="flex flex-col items-center gap-0.5 border-t border-line py-3">
        <Link href="/" target="_blank" aria-label="Ver site (abre noutra janela)" className={cn(ITEM_BASE, ITEM_IDLE, "h-10 w-11 justify-center")} {...bind("Ver site")}>
          <ExternalLink className="h-[18px] w-[18px] text-muted" aria-hidden />
        </Link>
        <Link
          href={profileHref}
          aria-label="Perfil"
          aria-current={profileActive ? "page" : undefined}
          className={cn(ITEM_BASE, profileActive ? ITEM_ACTIVE : ITEM_IDLE, "h-10 w-11 justify-center")}
          {...bind("Perfil")}
        >
          <UserCog className="h-[18px] w-[18px] text-muted" aria-hidden />
        </Link>
        {installVisible ? (
          <button
            type="button"
            onClick={install}
            aria-label="Instalar aplicação"
            title="Instalar aplicação"
            className={cn(ITEM_BASE, ITEM_IDLE, "h-10 w-11 justify-center")}
            {...bind("Instalar aplicação")}
          >
            <Download className="h-[18px] w-[18px] text-muted" aria-hidden />
          </button>
        ) : null}
        <button type="button" onClick={onSignOut} aria-label="Sair" className={cn(ITEM_BASE, SIGN_OUT_ITEM, "h-10 w-11 justify-center")} {...bind("Sair")}>
          <LogOut className="h-[18px] w-[18px]" aria-hidden />
        </button>
        {node}
      </div>
    );
  }
  return (
    <div className="space-y-0.5 border-t border-line p-3">
      <Link href="/" target="_blank" className={FOOTER_ITEM} onClick={onNavigate}>
        <ExternalLink className="h-4 w-4 text-muted" aria-hidden />
        Ver site
      </Link>
      <Link
        href={profileHref}
        onClick={onNavigate}
        aria-current={profileActive ? "page" : undefined}
        className={cn(FOOTER_ITEM, profileActive && "bg-accent-soft text-cream")}
      >
        <UserCog className="h-4 w-4 text-muted" aria-hidden />
        Perfil
      </Link>
      {installVisible ? (
        <button
          type="button"
          onClick={install}
          className={cn(FOOTER_ITEM, "w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent")}
        >
          <Download className="h-4 w-4 text-muted" aria-hidden />
          Instalar aplicação
        </button>
      ) : null}
      <button type="button" onClick={onSignOut} className={cn(FOOTER_ITEM, "w-full", SIGN_OUT_ITEM)}>
        <LogOut className="h-4 w-4" aria-hidden />
        Sair
      </button>
    </div>
  );
}

