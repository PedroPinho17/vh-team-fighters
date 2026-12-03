"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { isSafeHref } from "@vh/shared";
import { cn } from "@/lib/utils";
import { PUBLIC_MODULE_DEFAULTS, isPathEnabled, type PublicModules } from "@/lib/modules";
import { DEFAULT_NAV_LINKS, type NavLink } from "@/lib/site-content";
import { NAV_CLASSES, desktopNavBreakpoint } from "@/lib/nav-layout";

type Props = {
  logoUrl?: string | null;
  clubName?: string | null;
  navLinks?: NavLink[];
  modules?: PublicModules;
};

export function SiteHeader({
  logoUrl,
  clubName,
  navLinks = DEFAULT_NAV_LINKS,
  modules = PUBLIC_MODULE_DEFAULTS,
}: Props) {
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
  const layout = NAV_CLASSES[desktopNavBreakpoint(links.map((l) => l.label))];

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
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between gap-8 px-5">
        <Link href="/" className="flex shrink-0 items-center gap-3" aria-label={`${brand}: início`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt=""
            className="h-11 w-11 object-contain"
            onError={() => setSrc("/logo.png")}
          />
          <span className="whitespace-nowrap font-display text-2xl leading-none tracking-wide text-cream">
            {brandShort}
          </span>
        </Link>
        <nav className={cn("min-w-0 items-center gap-4", layout.nav)} aria-label="Principal">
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
              {link.label}
            </Link>
          ))}
        </nav>
        <button
          type="button"
          className={cn(
            "-mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-cream hover:bg-white/5",
            layout.toggle,
          )}
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? "Fechar menu" : "Abrir menu"}
          aria-expanded={open}
          aria-controls="mobile-nav"
        >
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>
      {open && (
        <div
          id="mobile-nav"
          className={cn(
            "fixed inset-x-0 bottom-0 top-20 overflow-y-auto border-t border-line bg-ink",
            layout.toggle,
          )}
        >
          <nav className="mx-auto flex max-w-7xl flex-col px-5 py-4" aria-label="Menu móvel">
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
                {link.label}
                {isActive(link.href) && <span aria-hidden className="h-2 w-2 rounded-full bg-accent" />}
              </Link>
            ))}
          </nav>
        </div>
      )}
    </header>
  );
}
