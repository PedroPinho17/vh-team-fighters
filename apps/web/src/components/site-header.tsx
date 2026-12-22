"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Menu, Phone, X } from "lucide-react";
import { MediaImage } from "@/components/ui/media-image";
import { cn } from "@/lib/utils";
import { PUBLIC_MODULE_DEFAULTS, type PublicModules } from "@/lib/modules";
import type { PublicLocale } from "@/lib/locale";
import { LanguageSelect } from "@/components/language-select";
import { PublicPushBell } from "@/components/public-push/public-push-bell";
import type { PublicPushStatus } from "@/lib/public-push";
import { NavAnchor } from "@/components/nav-anchor";
import { NavDropdown } from "@/components/nav-dropdown";
import type { HeaderLabels } from "@/lib/public-ui-labels";
import { getFocusableElements, getNextFocus } from "@/lib/focus-trap";
import {
  fromResolvedNav,
  linkIsActive,
  linksHaveActive,
  toHeaderNav,
  type ApiNavNode,
  type HeaderLink,
} from "@/lib/nav-api";
import { resolvePublicNav, type NavContentFlags } from "@/lib/public-nav";
import {
  headerBrandAccessibleName,
  resolveHeaderBrandLines,
} from "@/lib/header-brand";
import { useBrand } from "@/components/brand-provider";

type Props = {
  logoUrl?: string | null;
  clubName?: string | null;
  /** Primary crest wordmark line (default «VH TEAM»). */
  headerBrandLine1?: string | null;
  /** Secondary crest wordmark line (default «FIGHTERS»; empty = single line). */
  headerBrandLine2?: string | null;
  modules?: PublicModules;
  /** Which content-backed pages actually have content (hidden from the nav when false). */
  hasContent?: NavContentFlags;
  /**
   * Menu managed in /admin/menu (GET /api/public/nav). When it is missing (API down) the
   * built-in tree (PUBLIC_NAV_TREE) is resolved from `modules` / `hasContent` instead.
   */
  navItems?: ApiNavNode[] | null;
  locale?: PublicLocale;
  /** Texts in the page language, from headerLabels(t(locale)) on the server. */
  labels: HeaderLabels;
  phone?: string | null;
  email?: string | null;
  enrollmentsOpen?: boolean;
  /** Visitor notifications (bell); hidden when off. */
  pushStatus?: PublicPushStatus | null;
  /**
   * The header is always fixed, so pages need an 80px spacer under it. Default: on every
   * page except the home page, whose hero runs underneath the header.
   */
  showSpacer?: boolean;
  /** An association event is 14 days away or less: red dot next to «Associação». */
  associationSoon?: boolean;
};

export function SiteHeader({
  logoUrl,
  clubName,
  headerBrandLine1,
  headerBrandLine2,
  modules = PUBLIC_MODULE_DEFAULTS,
  hasContent,
  navItems,
  locale = "pt",
  labels,
  phone,
  email,
  enrollmentsOpen = true,
  pushStatus = null,
  showSpacer,
  associationSoon = false,
}: Props) {
  const copy = labels;
  const siteBrand = useBrand();
  const brand = clubName?.trim() || siteBrand.clubName;
  const wordmark = resolveHeaderBrandLines({
    line1: headerBrandLine1,
    line2: headerBrandLine2,
  });
  const brandLabel = headerBrandAccessibleName(wordmark);
  const items = navItems
    ? toHeaderNav(navItems)
    : fromResolvedNav(resolvePublicNav(modules, hasContent), (key) => copy.nav[key] ?? key);
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [src, setSrc] = useState(logoUrl || "/logo.png");
  const toggleRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  const onHome = pathname === "/";
  const spacer = showSpacer ?? !onHome;
  const phoneHref = phone ? `tel:${phone.replace(/\s/g, "")}` : null;
  const mailHref = email ? `mailto:${email}` : null;

  useEffect(() => {
    setSrc(logoUrl || "/logo.png");
  }, [logoUrl]);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 48);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Mobile drawer: scroll lock, inert page, Escape, Tab trap and focus handover.
  useEffect(() => {
    if (!open) {
      if (wasOpen.current) toggleRef.current?.focus();
      wasOpen.current = false;
      return;
    }
    wasOpen.current = true;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const main = document.getElementById("conteudo");
    const previousInert = main?.inert ?? false;
    if (main) main.inert = true;

    const firstInDrawer = getFocusableElements<HTMLElement>([drawerRef.current])[0];
    firstInDrawer?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        return;
      }
      if (e.key !== "Tab") return;
      const focusable = getFocusableElements<HTMLElement>([toggleRef.current, drawerRef.current]);
      const next = getNextFocus(focusable, document.activeElement as HTMLElement | null, e.shiftKey);
      if (next) {
        e.preventDefault();
        next.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      if (main) main.inert = previousInert;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const navLabelFor = (link: HeaderLink): ReactNode =>
    associationSoon && link.href.split(/[?#]/)[0] === "/associacao" ? (
      <>
        {link.label}
        <span
          aria-hidden
          data-testid="nav-association-dot"
          className="ml-1.5 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-accent align-middle"
        />
        <span className="sr-only"> ({copy.associationSoon})</span>
      </>
    ) : (
      link.label
    );

  const solid = !onHome || scrolled || open;

  return (
    <>
      <header
        className={cn(
          "fixed inset-x-0 top-[var(--announcement-offset,0px)] z-40 border-b pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pt-[env(safe-area-inset-top)] transition-[background-color,backdrop-filter,border-color] duration-300",
          solid
            ? "border-line bg-ink/95 backdrop-blur-md"
            : "border-transparent bg-transparent backdrop-blur-none",
        )}
      >
        <div className="mx-auto flex h-20 max-w-[1200px] items-center justify-between gap-3 px-6">
          <Link
            href="/"
            className="flex min-w-0 shrink items-center gap-2.5 sm:gap-3"
            aria-label={`${brandLabel}: ${copy.homeLink}`}
          >
            {/* Optimised to its 44px box, and low priority so it never competes with the hero (LCP). */}
            <MediaImage
              src={src}
              alt=""
              width={44}
              height={44}
              sizes="44px"
              loading="eager"
              fetchPriority="low"
              className="h-11 w-11 shrink-0 object-contain"
              onError={() => setSrc("/logo.png")}
            />
            <span
              className={
                wordmark.line2
                  ? "flex flex-col justify-center leading-none whitespace-nowrap"
                  : "flex items-center leading-none whitespace-nowrap"
              }
              aria-hidden="true"
            >
              <span className="font-display text-[1.05rem] tracking-[0.06em] text-cream sm:text-xl sm:tracking-[0.08em]">
                {wordmark.line1}
              </span>
              {/* Space between the lines so the visible text reads «VH TEAM FIGHTERS», as the link's name. */}
              {wordmark.line2 ? " " : null}
              {wordmark.line2 ? (
                <span className="mt-0.5 font-display text-[0.95rem] tracking-[0.08em] text-cream sm:text-lg sm:tracking-[0.1em]">
                  {wordmark.line2}
                </span>
              ) : null}
            </span>
            <span className="sr-only">{brand}</span>
          </Link>

          {/* Desktop nav from 1200px up (drawer below). Tighter tracking/gap so 7 items fit at 1280. */}
          <nav
            className="hidden min-w-0 items-center gap-2 min-[1200px]:flex"
            aria-label={copy.mainNav}
          >
            {items.map((item) => {
              if (item.kind === "link") {
                const active = linkIsActive(pathname, item.href);
                return (
                  <NavAnchor
                    key={item.id}
                    href={item.href}
                    openInNewTab={item.openInNewTab}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative inline-flex min-h-11 items-center whitespace-nowrap px-2.5 text-[11px] font-medium uppercase tracking-[0.06em] text-cream/80 transition-colors hover:text-cream",
                      active &&
                        "text-cream after:absolute after:inset-x-2.5 after:bottom-1 after:h-0.5 after:bg-accent",
                    )}
                  >
                    {navLabelFor(item)}
                  </NavAnchor>
                );
              }
              return (
                <NavDropdown
                  key={item.id}
                  id={item.id}
                  label={item.label}
                  items={item.children}
                  pathname={pathname}
                  labelFor={navLabelFor}
                  submenuLabel={copy.submenu}
                  active={linksHaveActive(pathname, item.children)}
                />
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2 min-[1200px]:border-l min-[1200px]:border-line min-[1200px]:pl-3">
            {pushStatus?.enabled ? <PublicPushBell status={pushStatus} locale={locale} /> : null}
            <div className="hidden min-[1200px]:block">
              <LanguageSelect locale={locale} label={copy.language} />
            </div>
            {enrollmentsOpen && (
              <Link
                href="/contactos"
                className="hidden h-11 min-h-11 items-center rounded-md bg-accent px-4 text-[11px] font-semibold uppercase tracking-[0.1em] text-white transition-colors hover:bg-accent-strong min-[1200px]:inline-flex"
              >
                {copy.enroll}
              </Link>
            )}
            {/* Mobile drawer renders the same items as the desktop nav. */}
            <button
              ref={toggleRef}
              type="button"
              className="-mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-cream hover:bg-white/5 min-[1200px]:hidden"
              onClick={() => setOpen((v) => !v)}
              aria-label={open ? copy.menuClose : copy.menuOpen}
              aria-expanded={open}
              aria-controls={open ? "mobile-nav" : undefined}
            >
              {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>
      </header>

      {/* Outside <header>: its backdrop-filter would otherwise become the containing block of this fixed drawer. */}
      {open && (
        <div
          ref={drawerRef}
          id="mobile-nav"
          className="fixed inset-x-0 bottom-0 top-[calc(5rem+env(safe-area-inset-top)+var(--announcement-offset,0px))] z-[60] overflow-y-auto overscroll-contain border-t border-line bg-ink pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] min-[1200px]:hidden"
        >
          <nav
            className="mx-auto flex max-w-[1200px] flex-col px-6 pb-[calc(2.5rem+env(safe-area-inset-bottom))] pt-4"
            aria-label={copy.mobileMenu}
          >
            <div className="border-b border-line pb-4 pt-1">
              <LanguageSelect locale={locale} label={copy.language} variant="full" />
            </div>

            {(phoneHref || mailHref) && (
              <div className="flex flex-wrap gap-3 border-b border-line py-4">
                {phoneHref && (
                  <a
                    href={phoneHref}
                    className="inline-flex min-h-11 items-center gap-2 text-sm text-cream/85 hover:text-cream"
                  >
                    <Phone className="h-4 w-4 text-accent-bright" aria-hidden />
                    {phone}
                  </a>
                )}
                {mailHref && (
                  <a
                    href={mailHref}
                    className="inline-flex min-h-11 min-w-0 items-center break-all text-sm text-cream/85 hover:text-cream"
                  >
                    {email}
                  </a>
                )}
              </div>
            )}

            {items.map((item) => {
              if (item.kind === "link") {
                const active = linkIsActive(pathname, item.href);
                return (
                  <NavAnchor
                    key={item.id}
                    href={item.href}
                    openInNewTab={item.openInNewTab}
                    onClick={() => setOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-14 items-center justify-between border-b border-line font-display text-2xl tracking-wide text-cream/85 transition-colors hover:text-cream",
                      active && "text-cream",
                    )}
                  >
                    {navLabelFor(item)}
                    {active && <span aria-hidden className="h-2 w-2 rounded-full bg-accent" />}
                  </NavAnchor>
                );
              }
              return (
                <div key={item.id} className="border-b border-line py-3">
                  <p className="px-0 pb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                    {item.label}
                  </p>
                  <ul>
                    {item.children.map((child, index) => {
                      const active = linkIsActive(pathname, child.href);
                      return (
                        <li key={`${child.href}-${index}`}>
                          <NavAnchor
                            href={child.href}
                            openInNewTab={child.openInNewTab}
                            onClick={() => setOpen(false)}
                            aria-current={active ? "page" : undefined}
                            className={cn(
                              "flex min-h-12 items-center justify-between text-lg text-cream/85 hover:text-cream",
                              active && "text-cream",
                            )}
                          >
                            {navLabelFor(child)}
                            {active && (
                              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-accent" />
                            )}
                          </NavAnchor>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}

            {enrollmentsOpen && (
              <Link
                href="/contactos"
                onClick={() => setOpen(false)}
                className="mt-6 inline-flex min-h-12 items-center justify-center rounded-md bg-accent px-5 text-sm font-semibold uppercase tracking-[0.14em] text-white hover:bg-accent-strong"
              >
                {copy.enroll}
              </Link>
            )}
          </nav>
        </div>
      )}

      {spacer && <div aria-hidden className="h-[calc(5rem+env(safe-area-inset-top))]" />}
    </>
  );
}
