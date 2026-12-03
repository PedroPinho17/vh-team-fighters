"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { isSafeHref } from "@vh/shared";
import { cn } from "@/lib/utils";
import { PUBLIC_MODULE_DEFAULTS, isPathEnabled, type PublicModules } from "@/lib/modules";
import { DEFAULT_NAV_LINKS, type NavLink } from "@/lib/site-content";
import { LANGUAGE_SWITCHER_PX, NAV_CLASSES, desktopNavBreakpoint } from "@/lib/nav-layout";
import { localeCookieValue, PUBLIC_LOCALES, type PublicLocale } from "@/lib/locale";
import { navLabel, t } from "@/lib/i18n";

type Props = {
  logoUrl?: string | null;
  clubName?: string | null;
  navLinks?: NavLink[];
  modules?: PublicModules;
  locale?: PublicLocale;
};

/**
 * `compact`: desktop header bar (mouse), sized to LANGUAGE_SWITCHER_PX.
 * `touch`: mobile drawer, every button a full 44x44px target.
 */
function LanguageSwitcher({
  locale,
  variant = "compact",
}: {
  locale: PublicLocale;
  variant?: "compact" | "touch";
}) {
  const router = useRouter();
  const copy = t(locale);
  const touch = variant === "touch";
  return (
    <div
      role="group"
      aria-label={copy.language}
      className={cn(
        "shrink-0",
        touch
          ? "flex flex-wrap gap-2"
          : "inline-flex h-11 items-stretch rounded-md border border-line bg-ink/80",
      )}
    >
      {PUBLIC_LOCALES.map((code) => (
        <button
          key={code}
          type="button"
          aria-pressed={locale === code}
          className={cn(
            "inline-flex items-center justify-center font-semibold uppercase tracking-wide",
            touch
              ? "h-11 min-w-11 rounded-md border border-line px-3 text-sm"
              : "min-h-11 px-1.5 text-[11px]",
            locale === code
              ? "border-accent bg-accent text-white"
              : "text-cream/70 hover:text-cream",
          )}
          onClick={() => {
            if (locale === code) return;
            document.cookie = localeCookieValue(code);
            router.refresh();
          }}
        >
          {code}
        </button>
      ))}
    </div>
  );
}

export function SiteHeader({
  logoUrl,
  clubName,
  navLinks = DEFAULT_NAV_LINKS,
  modules = PUBLIC_MODULE_DEFAULTS,
  locale = "pt",
}: Props) {
  const copy = t(locale);
  const brand = clubName?.trim() || "VH Team Fighters";
  // Defence in depth: the API already validates nav links, but only ever render
  // same-site "/paths" or http(s) URLs (never javascript:, data: or "//host").
  const safeLinks = (navLinks ?? []).filter(
    (link) => isSafeHref(link.href) && link.label?.trim(),
  );
  const links = (safeLinks.length ? safeLinks : DEFAULT_NAV_LINKS).filter((link) =>
    isPathEnabled(link.href, modules),
  );
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [src, setSrc] = useState(logoUrl || "/logo.png");
  const onHome = pathname === "/";
  const brandShort = brand.replace(/Team Fighters/i, "TEAM").toUpperCase();
  const layout = NAV_CLASSES[
    desktopNavBreakpoint(
      links.map((link) => navLabel(link.href, link.label, locale)),
      LANGUAGE_SWITCHER_PX,
    )
  ];

  useEffect(() => {
    setSrc(logoUrl || "/logo.png");
  }, [logoUrl]);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Mobile menu: lock page scroll and close on Escape while it is open.
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header
      className={cn(
        "inset-x-0 top-0 z-40",
        onHome && !open ? "absolute" : "sticky border-b border-line bg-ink",
      )}
    >
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between gap-2 px-5 sm:gap-8">
        <Link href="/" className="flex min-w-0 shrink items-center gap-3" aria-label={`${brand}: ${copy.homeLink}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt=""
            className="h-11 w-11 object-contain"
            onError={() => setSrc("/logo.png")}
          />
          <span className="max-w-[6.5rem] truncate font-display text-2xl leading-none tracking-wide text-cream sm:max-w-none">
            {brandShort}
          </span>
        </Link>
        <nav className={cn("min-w-0 items-center gap-2", layout.nav)} aria-label={copy.mainNav}>
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={isActive(link.href) ? "page" : undefined}
              className={cn(
                "relative whitespace-nowrap py-2 text-xs font-medium uppercase tracking-[0.1em] text-cream/80 transition-colors hover:text-cream",
                isActive(link.href) &&
                  "text-cream after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:bg-accent",
              )}
            >
              {navLabel(link.href, link.label, locale)}
            </Link>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-1">
          {/* Desktop only (same breakpoint as the nav); on mobile it lives in the drawer. */}
          <div className={layout.nav}>
            <LanguageSwitcher locale={locale} />
          </div>
          <button
          type="button"
          className={cn(
            "-mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-cream hover:bg-white/5",
            layout.toggle,
          )}
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? copy.menuClose : copy.menuOpen}
          aria-expanded={open}
          aria-controls="mobile-nav"
        >
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
        </div>
      </div>
      {open && (
        <div
          id="mobile-nav"
          className={cn(
            "fixed inset-x-0 bottom-0 top-20 overflow-y-auto border-t border-line bg-ink",
            layout.toggle,
          )}
        >
          <nav className="mx-auto flex max-w-7xl flex-col px-5 py-4" aria-label={copy.mobileMenu}>
            <div className="border-b border-line py-3">
              <LanguageSwitcher locale={locale} variant="touch" />
            </div>
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                aria-current={isActive(link.href) ? "page" : undefined}
                className={cn(
                  "flex min-h-14 items-center justify-between border-b border-line font-display text-2xl tracking-wide text-cream/85 transition-colors hover:text-cream",
                  isActive(link.href) && "text-cream",
                )}
              >
                {navLabel(link.href, link.label, locale)}
                {isActive(link.href) && <span aria-hidden className="h-2 w-2 rounded-full bg-accent" />}
              </Link>
            ))}
          </nav>
        </div>
      )}
    </header>
  );
}
