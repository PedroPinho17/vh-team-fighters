"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  BadgePercent,
  Bot,
  Building2,
  CalendarDays,
  CircleHelp,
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
  Lock,
  ListTree,
  LogOut,
  Menu,
  Newspaper,
  ScrollText,
  Settings2,
  SlidersHorizontal,
  UserCog,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { cn, mediaUrl } from "@/lib/utils";
import { PROFILE_PATH } from "@/lib/admin-profile";
import { isBackofficeRole, normalizeRole, roleLabel } from "@/lib/roles";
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
  type AdminNavIcon,
} from "@/lib/admin-nav";
import { ASSISTANT_PATH, showAssistantShortcut } from "@/lib/assistant-shortcut";
import { AdminDocumentTitle } from "@/components/admin/admin-document-title";

const ICONS: Record<AdminNavIcon, typeof Home> = {
  dashboard: LayoutDashboard,
  athletes: IdCard,
  members: BadgePercent,
  payments: Wallet,
  plans: CreditCard,
  enrollments: Inbox,
  assistant: Bot,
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
  sponsors: Handshake,
  history: ScrollText,
  contact: Contact,
  settings: Settings2,
  translations: Languages,
  security: Lock,
  modules: SlidersHorizontal,
  users: UserCog,
  menu: ListTree,
};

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
  const drawerCloseRef = useRef<HTMLButtonElement>(null);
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
  const groups = groupAdminSections(filterAdminSections(ADMIN_SECTIONS, role, modules));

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

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Mobile drawer: lock page scroll, focus the close button, close on Escape.
  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    drawerCloseRef.current?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMobileOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [mobileOpen]);

  if (
    isPending ||
    !session ||
    deactivated ||
    mustChangePassword ||
    !isBackofficeRole(role)
  ) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ink text-muted">
        A verificar sessão...
      </div>
    );
  }

  async function signOut() {
    await authClient.signOut();
    router.replace("/admin/login");
  }

  function NavGroups({ onNavigate }: { onNavigate?: () => void }) {
    return (
      <div className="space-y-6">
        {groups.map((group) => (
          <div key={group.key}>
            <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
              {group.label}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((s) => {
                const active = isAdminNavActive(s, pathname);
                const Icon = ICONS[s.icon];
                return (
                  <li key={s.href}>
                    <Link
                      href={s.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "relative flex min-h-11 items-center gap-3 rounded-md px-3 text-sm transition-colors md:min-h-9",
                        active
                          ? "bg-accent-soft font-semibold text-cream before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-accent"
                          : "text-cream/75 hover:bg-white/5 hover:text-cream",
                      )}
                    >
                      <Icon
                        className={cn("h-4 w-4 shrink-0", active ? "text-accent-bright" : "text-muted")}
                        aria-hidden
                      />
                      {s.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    );
  }

  function SidebarFooter() {
    return (
      <div className="space-y-0.5 border-t border-line p-3">
        <Link
          href={PROFILE_PATH}
          aria-current={pathname === PROFILE_PATH ? "page" : undefined}
          className="flex min-h-11 items-center gap-3 rounded-md px-3 text-sm text-cream/75 hover:bg-white/5 hover:text-cream md:min-h-9"
        >
          <UserCog className="h-4 w-4 text-muted" aria-hidden />
          Perfil
        </Link>
        <Link
          href="/"
          target="_blank"
          className="flex min-h-11 items-center gap-3 rounded-md px-3 text-sm text-cream/75 hover:bg-white/5 hover:text-cream md:min-h-9"
        >
          <ExternalLink className="h-4 w-4 text-muted" aria-hidden />
          Ver site
        </Link>
        <button
          type="button"
          className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-sm text-cream/75 hover:bg-white/5 hover:text-cream md:min-h-9"
          onClick={signOut}
        >
          <LogOut className="h-4 w-4 text-muted" aria-hidden />
          Sair
        </button>
      </div>
    );
  }

  function Brand() {
    return (
      <Link href="/admin" className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="" className="h-9 w-9 object-contain" />
        <div>
          <p className="font-display text-xl leading-none tracking-wide">VH ADMIN</p>
          <p className="mt-1 text-[11px] uppercase tracking-widest text-muted">Backoffice</p>
        </div>
      </Link>
    );
  }

  return (
    <div className="min-h-screen bg-ink text-cream">
      <AdminDocumentTitle />
      <div className="flex min-h-screen">
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-panel md:flex">
          <div className="border-b border-line px-5 py-5">
            <Brand />
          </div>
          <nav className="flex-1 overflow-y-auto px-3 py-5" aria-label="Backoffice">
            <NavGroups />
          </nav>
          <SidebarFooter />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-line bg-ink/95 px-4 md:px-8">
            <div className="flex items-center gap-2 md:hidden">
              <button
                type="button"
                className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-line text-cream"
                aria-label="Abrir menu"
                aria-expanded={mobileOpen}
                aria-controls="admin-drawer"
                onClick={() => setMobileOpen(true)}
              >
                <Menu className="h-5 w-5" aria-hidden />
              </button>
              <Link href="/admin" className="font-display text-xl tracking-wide">
                VH ADMIN
              </Link>
            </div>
            <Link
              href={PROFILE_PATH}
              className="hidden items-center gap-3 text-sm text-muted hover:text-cream md:flex"
            >
              <ProfileAvatar image={user?.image} name={session.user.name} version={user?.updatedAt} />
              <span>
                Olá, <span className="text-cream">{session.user.name}</span>
                <span className="ml-2 rounded-sm border border-line px-1.5 py-0.5 text-[11px] uppercase tracking-widest text-cream/80">
                  {roleLabel(role)}
                </span>
              </span>
            </Link>
            <Link
              href="/"
              target="_blank"
              className="inline-flex min-h-11 items-center text-xs uppercase tracking-widest text-muted hover:text-cream md:hidden"
            >
              Ver site
            </Link>
          </header>

          <main id="conteudo" tabIndex={-1} className="min-w-0 flex-1 px-4 py-6 focus:outline-none md:px-8 md:py-8">
            {children}
          </main>
        </div>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="presentation">
          <button
            type="button"
            aria-label="Fechar menu"
            tabIndex={-1}
            className="absolute inset-0 bg-black/60"
            onClick={() => setMobileOpen(false)}
          />
          <div
            id="admin-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Menu do backoffice"
            className="absolute inset-y-0 left-0 flex w-[min(20rem,86vw)] flex-col border-r border-line bg-panel shadow-xl shadow-black/50"
          >
            <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-4">
              <Brand />
              <button
                ref={drawerCloseRef}
                type="button"
                className="inline-flex h-11 w-11 items-center justify-center rounded-md text-cream hover:bg-white/5"
                aria-label="Fechar menu"
                onClick={() => setMobileOpen(false)}
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            <Link
              href={PROFILE_PATH}
              onClick={() => setMobileOpen(false)}
              className="flex min-h-11 items-center gap-3 border-b border-line px-5 py-3 text-sm text-muted hover:text-cream"
            >
              <ProfileAvatar image={user?.image} name={session.user.name} version={user?.updatedAt} />
              <span>
                {session.user.name}
                <span className="ml-2 text-[11px] uppercase tracking-widest text-cream/80">
                  {roleLabel(role)}
                </span>
              </span>
            </Link>
            <nav className="flex-1 overflow-y-auto px-3 py-5" aria-label="Backoffice (móvel)">
              <NavGroups onNavigate={() => setMobileOpen(false)} />
            </nav>
            <SidebarFooter />
          </div>
        </div>
      )}

      {showAssistantShortcut({ role, modules, pathname }) && (
        // Below drawers (z-40) and modals (z-50), so it never covers a form.
        <Link
          href={ASSISTANT_PATH}
          aria-label="Abrir o assistente de IA"
          title="Assistente de IA"
          className="fixed bottom-5 right-5 z-30 inline-flex h-11 items-center gap-2 rounded-full border border-line-strong bg-panel px-4 text-sm text-cream/85 shadow-lg shadow-black/40 transition hover:border-accent hover:text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Bot className="h-4 w-4 text-accent-bright" aria-hidden />
          <span className="hidden sm:inline">Assistente</span>
        </Link>
      )}
    </div>
  );
}
