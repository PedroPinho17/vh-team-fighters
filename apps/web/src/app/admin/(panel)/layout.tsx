"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Bot, Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { cn, mediaUrl } from "@/lib/utils";
import { PROFILE_PATH } from "@/lib/admin-profile";
import { isBackofficeRole, normalizeRole, roleLabel } from "@/lib/roles";
import { SECOND_FACTOR_PATH, secondFactorPending } from "@/lib/second-factor";
import {
  getPublicModules,
  MODULES_CHANGED_EVENT,
  PUBLIC_MODULE_DEFAULTS,
  type ModulesChangedDetail,
  type PublicModules,
} from "@/lib/modules";
import {
  ADMIN_SECTIONS,
  filterAdminSections,
  groupAdminSections,
  isAdminNavActive,
  type AdminNavGroup,
} from "@/lib/admin-nav";
import {
  persistSidebarCollapsed,
  readNavGroupState,
  readStoredSidebarCollapsed,
  resolveOpenGroups,
  writeNavGroupState,
} from "@/lib/admin-sidebar-prefs";
import { ASSISTANT_PATH, showAssistantShortcut } from "@/lib/assistant-shortcut";
import { AdminDocumentTitle } from "@/components/admin/admin-document-title";
import { ADMIN_MOBILE_NAV_ID, AdminMobileNav } from "@/components/admin/admin-mobile-nav";
import { AdminPermissionGate } from "@/components/admin/admin-permission-gate";
import { useInitialSidebarCollapsed } from "@/components/admin/admin-sidebar-pref";
import {
  CollapsedNav,
  ENROLLMENTS_HREF,
  ExpandedNav,
  SidebarFooter,
  SidebarSearchButton,
} from "@/components/admin/admin-sidebar";
import { AdminCommandPalette, paletteItems } from "@/components/admin/admin-command-palette";

function ProfileAvatar({
  image,
  name,
  version,
}: {
  image?: string | null;
  name?: string | null;
  version?: string | number | Date | null;
}) {
  const src = mediaUrl(image, version);
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt="" className="h-8 w-8 shrink-0 rounded-full border border-line object-cover" />
    );
  }
  return (
    <span
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-panel text-xs font-semibold text-muted"
      aria-hidden
    >
      {(name ?? "?").charAt(0).toUpperCase()}
    </span>
  );
}

export default function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [modules, setModules] = useState<PublicModules>(PUBLIC_MODULE_DEFAULTS);
  const user = session?.user as
    | {
        role?: string;
        mustChangePassword?: boolean;
        active?: boolean;
        image?: string | null;
        updatedAt?: string | Date | null;
      }
    | undefined;
  const role = normalizeRole(user?.role);
  const mustChangePassword = Boolean(user?.mustChangePassword);
  const deactivated = user?.active === false;
  const secondFactor = secondFactorPending(session);
  const groups = useMemo(
    () => groupAdminSections(filterAdminSections(ADMIN_SECTIONS, role, modules)),
    [role, modules],
  );
  const assistantShortcut = showAssistantShortcut({ role, modules, pathname });
  const activeSection = useMemo(
    () =>
      groups
        .flatMap((g) => g.items.map((s) => ({ ...s, groupKey: g.key, groupLabel: g.label })))
        .find((s) => isAdminNavActive(s, pathname)),
    [groups, pathname],
  );
  const activeGroup: AdminNavGroup | null = activeSection?.groupKey ?? null;

  // Collapsed (72 px) or open (280 px): the server already rendered the cookie's choice.
  const initialCollapsed = useInitialSidebarCollapsed();
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [openGroups, setOpenGroups] = useState<Record<AdminNavGroup, boolean>>(() =>
    resolveOpenGroups(["club", "site", "system"], activeGroup, {}),
  );
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [pendingEnrollments, setPendingEnrollments] = useState(0);
  const showsEnrollments = groups.some((g) => g.items.some((s) => s.href === ENROLLMENTS_HREF));

  useEffect(() => {
    const stored = readStoredSidebarCollapsed();
    if (stored !== null) setCollapsed(stored);
    const saved = readNavGroupState();
    setOpenGroups((prev) => ({ ...prev, ...saved }));
  }, []);

  // Moving to a page opens its group, so the active item is never hidden.
  useEffect(() => {
    if (activeGroup) setOpenGroups((prev) => (prev[activeGroup] ? prev : { ...prev, [activeGroup]: true }));
  }, [activeGroup]);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      persistSidebarCollapsed(!prev);
      return !prev;
    });
  }, []);

  const toggleGroup = useCallback((key: AdminNavGroup) => {
    setOpenGroups((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      writeNavGroupState(next);
      return next;
    });
  }, []);

  // Requests still to handle, next to «Pedidos de inscrição» (refreshed on every page change).
  const signedIn = Boolean(session);
  useEffect(() => {
    if (!showsEnrollments || !modules.enrollments || !signedIn) {
      setPendingEnrollments(0);
      return;
    }
    let cancelled = false;
    adminFetch<{ count: number }>("/api/admin/enrollments/pending-count")
      .then((r) => {
        if (!cancelled) setPendingEnrollments(typeof r?.count === "number" ? r.count : 0);
      })
      .catch(() => {
        if (!cancelled) setPendingEnrollments(0);
      });
    return () => {
      cancelled = true;
    };
  }, [showsEnrollments, modules.enrollments, signedIn, pathname]);

  // Ctrl K / ⌘ K opens the page search from anywhere in the backoffice.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setMobileOpen(false);
        setPaletteOpen((open) => !open);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    getPublicModules()
      .then(setModules)
      .catch(() => setModules(PUBLIC_MODULE_DEFAULTS));

    // /admin/modulos announces each saved toggle; apply it to the sidebar immediately.
    function onModulesChanged(event: Event) {
      const { key, enabled } = (event as CustomEvent<ModulesChangedDetail>).detail ?? {};
      if (typeof key === "string" && typeof enabled === "boolean") {
        setModules((current) => (key in current ? { ...current, [key]: enabled } : current));
      }
    }
    window.addEventListener(MODULES_CHANGED_EVENT, onModulesChanged);
    return () => window.removeEventListener(MODULES_CHANGED_EVENT, onModulesChanged);
  }, []);

  useEffect(() => {
    if (!isPending && !session) {
      router.replace("/admin/login");
    }
  }, [isPending, session, router]);

  useEffect(() => {
    if (!isPending && session && deactivated) {
      void authClient.signOut().finally(() => {
        router.replace("/admin/login?reason=deactivated");
      });
    }
  }, [isPending, session, deactivated, router]);

  useEffect(() => {
    if (!isPending && session && !deactivated && mustChangePassword) {
      router.replace("/admin/change-password");
    }
  }, [isPending, session, deactivated, mustChangePassword, router]);

  useEffect(() => {
    if (
      !isPending &&
      session &&
      !deactivated &&
      !mustChangePassword &&
      !isBackofficeRole(role)
    ) {
      router.replace("/admin/login");
    }
  }, [isPending, session, deactivated, mustChangePassword, role, router]);

  // Management roles need a second factor before any backoffice page (the API refuses too).
  useEffect(() => {
    if (!isPending && session && !deactivated && !mustChangePassword && secondFactor) {
      router.replace(SECOND_FACTOR_PATH);
    }
  }, [isPending, session, deactivated, mustChangePassword, secondFactor, router]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  if (
    isPending ||
    !session ||
    deactivated ||
    mustChangePassword ||
    secondFactor ||
    !isBackofficeRole(role)
  ) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-ink text-muted">
        A verificar sessão...
      </div>
    );
  }

  async function signOut() {
    await authClient.signOut();
    router.replace("/admin/login");
  }

  function Brand({ compact = false }: { compact?: boolean }) {
    return (
      <Link href="/admin" className="flex min-w-0 items-center gap-3" aria-label={compact ? "VH Admin, painel" : undefined}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="" className="h-9 w-9 shrink-0 object-contain" />
        {compact ? null : (
          <div className="min-w-0">
            <p className="font-display text-xl leading-none tracking-wide">VH ADMIN</p>
            <p className="mt-1 text-[11px] uppercase tracking-widest text-muted">Backoffice</p>
          </div>
        )}
      </Link>
    );
  }

  const sidebarToggle = (
    <button
      type="button"
      onClick={toggleCollapsed}
      aria-expanded={!collapsed}
      aria-controls="admin-sidebar"
      aria-label={collapsed ? "Abrir barra lateral" : "Recolher barra lateral"}
      title={collapsed ? "Abrir barra lateral" : "Recolher barra lateral"}
      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-line-strong text-cream/85 transition hover:bg-white/5 hover:text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      {collapsed ? <PanelLeftOpen className="h-[18px] w-[18px]" aria-hidden /> : <PanelLeftClose className="h-[18px] w-[18px]" aria-hidden />}
    </button>
  );

  const openPalette = () => {
    setMobileOpen(false);
    setPaletteOpen(true);
  };

  return (
    <div className="min-h-dvh bg-ink text-cream">
      <AdminDocumentTitle />
      <div className="flex min-h-dvh">
        <aside
          id="admin-sidebar"
          data-collapsed={collapsed ? "true" : "false"}
          className={cn(
            "sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-panel transition-[width] duration-200 motion-reduce:transition-none lg:flex",
            collapsed ? "w-[72px]" : "w-[280px]",
          )}
        >
          {collapsed ? (
            <>
              <div className="flex justify-center border-b border-line py-4">
                <Brand compact />
              </div>
              <div className="pt-3">
                <SidebarSearchButton collapsed onOpen={openPalette} />
              </div>
              <nav className="flex-1 overflow-y-auto overflow-x-hidden px-2 py-3" aria-label="Backoffice">
                <CollapsedNav groups={groups} pathname={pathname} pendingEnrollments={pendingEnrollments} />
              </nav>
              <SidebarFooter collapsed profileHref={PROFILE_PATH} profileActive={pathname === PROFILE_PATH} onSignOut={signOut} />
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
                <Brand />
                {sidebarToggle}
              </div>
              <div className="px-3 pt-4">
                <SidebarSearchButton collapsed={false} onOpen={openPalette} />
              </div>
              <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Backoffice">
                <ExpandedNav
                  groups={groups}
                  pathname={pathname}
                  pendingEnrollments={pendingEnrollments}
                  openGroups={openGroups}
                  onToggleGroup={toggleGroup}
                />
              </nav>
              <SidebarFooter collapsed={false} profileHref={PROFILE_PATH} profileActive={pathname === PROFILE_PATH} onSignOut={signOut} />
            </>
          )}
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex min-h-16 items-center justify-between gap-3 border-b border-line bg-ink/95 px-4 pt-[env(safe-area-inset-top)] md:px-8">
            <div className="flex min-w-0 items-center gap-2 lg:hidden">
              <button
                type="button"
                className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-line text-cream"
                aria-label="Abrir menu"
                aria-expanded={mobileOpen}
                aria-controls={mobileOpen ? ADMIN_MOBILE_NAV_ID : undefined}
                onClick={() => setMobileOpen(true)}
              >
                <Menu className="h-5 w-5" aria-hidden />
              </button>
              <Link href="/admin" className="inline-flex min-h-11 items-center font-display text-xl tracking-wide">
                VH ADMIN
              </Link>
            </div>
            <div className="hidden min-w-0 items-center gap-4 lg:flex">
              {collapsed ? sidebarToggle : null}
              {activeSection ? (
                <nav aria-label="Localização" className="min-w-0 truncate text-sm">
                  <span className="text-muted">{activeSection.groupLabel}</span>
                  <span aria-hidden className="text-muted">
                    {" / "}
                  </span>
                  <span className="text-cream" aria-current="page">
                    {activeSection.label}
                  </span>
                </nav>
              ) : null}
            </div>
            <Link
              href={PROFILE_PATH}
              className="hidden min-w-0 items-center gap-3 text-sm text-muted hover:text-cream lg:flex"
            >
              <span>
                Olá, <span className="font-semibold text-cream">{session.user.name}</span>
                <span className="ml-2 rounded-sm border border-line px-1.5 py-0.5 text-[11px] uppercase tracking-widest text-cream/80">
                  {roleLabel(role)}
                </span>
              </span>
              <ProfileAvatar image={user?.image} name={session.user.name} version={user?.updatedAt} />
            </Link>
            <Link
              href="/"
              target="_blank"
              className="inline-flex min-h-11 shrink-0 items-center text-xs uppercase tracking-widest text-muted hover:text-cream lg:hidden"
            >
              Ver site
            </Link>
          </header>

          <main
            id="conteudo"
            tabIndex={-1}
            className={cn(
              // pb-24 on phones: the last row's actions scroll clear of the floating Assistente
              // button (bottom right) and of the Next.js dev badge (bottom left, dev only).
              "min-w-0 flex-1 px-4 pb-24 pt-6 focus:outline-none md:px-8 md:pb-8 md:pt-8",
              assistantShortcut && "md:pb-24",
            )}
          >
            <AdminPermissionGate role={role}>{children}</AdminPermissionGate>
          </main>
        </div>
      </div>

      {mobileOpen && (
        <AdminMobileNav onClose={() => setMobileOpen(false)} brand={<Brand />}>
          <Link
            href={PROFILE_PATH}
            onClick={() => setMobileOpen(false)}
            className="flex min-h-11 items-center gap-3 border-b border-line px-5 py-3 text-sm text-muted hover:text-cream"
          >
            <ProfileAvatar image={user?.image} name={session.user.name} version={user?.updatedAt} />
            <span className="min-w-0 break-words">
              {session.user.name}
              <span className="ml-2 text-[11px] uppercase tracking-widest text-cream/80">
                {roleLabel(role)}
              </span>
            </span>
          </Link>
          <div className="px-3 pt-4">
            <SidebarSearchButton collapsed={false} onOpen={openPalette} />
          </div>
          <nav className="flex-1 overflow-y-auto overscroll-contain px-3 py-4" aria-label="Backoffice (móvel)">
            <ExpandedNav
              groups={groups}
              pathname={pathname}
              pendingEnrollments={pendingEnrollments}
              openGroups={openGroups}
              onToggleGroup={toggleGroup}
              onNavigate={() => setMobileOpen(false)}
            />
          </nav>
          <SidebarFooter
            collapsed={false}
            profileHref={PROFILE_PATH}
            profileActive={pathname === PROFILE_PATH}
            onSignOut={signOut}
            onNavigate={() => setMobileOpen(false)}
          />
        </AdminMobileNav>
      )}

      {paletteOpen ? (
        <AdminCommandPalette
          items={paletteItems(groups, PROFILE_PATH)}
          onClose={() => setPaletteOpen(false)}
          onNavigate={(href) => router.push(href)}
        />
      ) : null}

      {assistantShortcut && (
        // Below drawers (z-40) and modals (z-50), so it never covers a form.
        <Link
          href={ASSISTANT_PATH}
          aria-label="Abrir o assistente de IA"
          title="Assistente de IA"
          className="fixed bottom-safe right-safe z-30 inline-flex h-11 items-center gap-2 rounded-full border border-line-strong bg-panel px-4 text-sm text-cream/85 shadow-lg shadow-black/40 transition hover:border-accent hover:text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Bot className="h-4 w-4 text-accent-bright" aria-hidden />
          <span className="hidden sm:inline">Assistente</span>
        </Link>
      )}
    </div>
  );
}
