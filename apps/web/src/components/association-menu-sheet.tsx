"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { ChevronLeft, ChevronRight, Moon, Sun, X } from "lucide-react";
import {
  formatMenuPrice,
  formatMenuUpdated,
  MENU_THEME_STORAGE_KEY,
  menuCategoryPath,
  menuNeighbours,
  menuSlugFromPath,
  parseMenuTheme,
  pickMenuCategory,
  type MenuTheme,
  type PublicMenu,
  type PublicMenuItem,
} from "@/lib/association-menu";
import { cn, mediaUrl } from "@/lib/utils";
import { useBrand } from "@/components/brand-provider";

/**
 * Colours of the two «papers». Overriding the design tokens on the wrapper re-themes every
 * Tailwind colour below it (the theme is declared `inline` in globals.css).
 */
const THEME_VARS: Record<MenuTheme, CSSProperties> = {
  dark: {
    "--menu-desc": "rgba(243, 239, 230, 0.66)",
    "--menu-dim": "rgba(243, 239, 230, 0.52)",
    colorScheme: "dark",
  } as CSSProperties,
  light: {
    "--ink": "#f7f5ef",
    "--panel": "#efece4",
    "--cream": "#16181d",
    "--muted": "#5f6570",
    "--line": "rgba(22, 24, 29, 0.10)",
    "--line-strong": "rgba(22, 24, 29, 0.20)",
    "--accent": "#c8102e",
    "--accent-bright": "#c8102e",
    "--menu-desc": "rgba(22, 24, 29, 0.70)",
    "--menu-dim": "rgba(22, 24, 29, 0.62)",
    colorScheme: "light",
  } as CSSProperties,
};

type Props = {
  menu: PublicMenu;
  logoUrl: string;
  /** «Associação» when that page is on, else the home page. */
  backHref: string;
  backLabel: string;
  /** Category to open first (from /associacao/ementa/[categoria]); the first one otherwise. */
  initialCategorySlug?: string;
};

/** scrollLeft that centres `tab` in `bar`, kept inside the scrollable range. */
export function centredTabLeft(
  bar: Pick<HTMLElement, "clientWidth" | "scrollWidth">,
  tab: Pick<HTMLElement, "offsetLeft" | "clientWidth">,
): number {
  const max = Math.max(0, bar.scrollWidth - bar.clientWidth);
  const left = tab.offsetLeft - (bar.clientWidth - tab.clientWidth) / 2;
  return Math.min(max, Math.max(0, Math.round(left)));
}

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function MenuRow({
  item,
  compact,
  onPhoto,
}: {
  item: PublicMenuItem;
  compact: boolean;
  onPhoto: (item: PublicMenuItem, trigger: HTMLButtonElement) => void;
}) {
  const [photoBroken, setPhotoBroken] = useState(false);
  const photo = !photoBroken ? mediaUrl(item.imageUrl) : null;
  const out = !item.available;
  return (
    <li
      className={cn(
        "flex gap-4 border-b border-line last:border-b-0",
        // A photo beside a name with no description: centre the name and price on it.
        item.description ? "items-start" : "items-center",
        compact ? "py-3" : "py-4",
      )} data-menu-item={item.id}>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-4">
          <h3
            className={cn(
              "m-0 leading-snug",
              compact ? "text-[15px] font-medium" : "text-base font-semibold",
              out && "text-[color:var(--menu-dim)]",
            )}
          >
            {item.name}
          </h3>
          {out ? (
            <span className="shrink-0 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Esgotado</span>
          ) : (
            <span className="shrink-0 whitespace-nowrap text-[15px] font-semibold tabular-nums">
              {formatMenuPrice(item.priceCents)}
            </span>
          )}
        </div>
        {item.description ? (
          <p
            className={cn(
              "m-0 leading-relaxed",
              compact ? "mt-0.5 text-[12.5px]" : "mt-1.5 text-[13.5px]",
              out ? "text-[color:var(--menu-dim)]" : "text-[color:var(--menu-desc)]",
            )}
          >
            {item.description}
          </p>
        ) : null}
      </div>
      {photo ? (
        <button
          type="button"
          onClick={(e) => onPhoto(item, e.currentTarget)}
          aria-label={`Ver fotografia: ${item.name}`}
          className="h-[76px] w-[76px] shrink-0 cursor-zoom-in overflow-hidden rounded-md bg-line sm:h-[92px] sm:w-[92px]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- media keys come from S3, sized by CSS */}
          <img
            src={photo}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => setPhotoBroken(true)}
            className={cn("block h-full w-full object-cover", out && "opacity-45 grayscale")}
          />
        </button>
      ) : null}
    </li>
  );
}

function PhotoLightbox({ item, onClose }: { item: PublicMenuItem; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const photo = mediaUrl(item.imageUrl);

  useEffect(() => {
    closeRef.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      // One focusable element: keep Tab on it.
      if (e.key === "Tab") {
        e.preventDefault();
        closeRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 sm:items-center sm:p-6"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={item.name}
        className="relative w-full max-w-[520px] overflow-hidden rounded-t-2xl bg-ink pb-[env(safe-area-inset-bottom)] text-cream sm:rounded-xl sm:pb-0"
      >
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- same media as the row thumbnail
          <img src={photo} alt={item.name} className="block aspect-square w-full object-cover" />
        ) : null}
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Fechar fotografia"
          className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-black/70 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <X className="h-[18px] w-[18px]" aria-hidden />
        </button>
        <div className="px-5 pb-6 pt-4">
          <div className="flex items-baseline justify-between gap-4">
            <h3 className="m-0 text-lg font-semibold">{item.name}</h3>
            <span className="shrink-0 font-semibold tabular-nums">
              {item.available ? formatMenuPrice(item.priceCents) : "Esgotado"}
            </span>
          </div>
          {item.description ? (
            <p className="mt-1.5 text-sm leading-relaxed text-[color:var(--menu-desc)]">{item.description}</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/**
 * The table menu (/associacao/ementa): a centred «sheet» framed by two lines from top to
 * bottom, the logo at both ends, sticky category tabs, optional photos with a zoom view and a
 * dark / light paper switch remembered on the device. One category is shown at a time, like a
 * page of a printed menu; the tabs and the previous / next bar turn the page and keep the
 * address in step (/associacao/ementa/[categoria]) without reloading.
 */
export function AssociationMenuSheet({ menu, logoUrl, backHref, backLabel, initialCategorySlug }: Props) {
  const brand = useBrand();
  const [theme, setTheme] = useState<MenuTheme>("dark");
  const [updated, setUpdated] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(
    () => pickMenuCategory(menu.categories, initialCategorySlug)?.slug ?? null,
  );
  const [photo, setPhoto] = useState<PublicMenuItem | null>(null);
  const photoTrigger = useRef<HTMLButtonElement | null>(null);
  const tabsRef = useRef<HTMLElement>(null);
  const topRef = useRef<HTMLDivElement>(null);

  // Saved choice, else the device preference. Read after mount so server and client agree.
  useEffect(() => {
    let saved: MenuTheme | null = null;
    try {
      saved = parseMenuTheme(window.localStorage.getItem(MENU_THEME_STORAGE_KEY));
    } catch {
      saved = null;
    }
    const prefersLight =
      typeof window.matchMedia === "function" && window.matchMedia("(prefers-color-scheme: light)").matches;
    setTheme(saved ?? (prefersLight ? "light" : "dark"));
  }, []);

  // «hoje» / «ontem» depend on the visitor's clock, not on when the page was cached.
  useEffect(() => {
    setUpdated(formatMenuUpdated(menu.updatedAt));
  }, [menu.updatedAt]);

  // Browser back / forward between categories.
  useEffect(() => {
    const onPop = () => {
      const slug = menuSlugFromPath(window.location.pathname);
      setActive(pickMenuCategory(menu.categories, slug)?.slug ?? null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [menu.categories]);

  // Centres the active tab inside the bar. Only the bar scrolls, and only sideways:
  // scrollIntoView would also move the page (and the bar itself) vertically on iOS Safari.
  const firstCentre = useRef(true);
  useEffect(() => {
    const bar = tabsRef.current;
    const tab = active ? bar?.querySelector<HTMLElement>(`[data-tab="${active}"]`) : null;
    if (!bar || !tab) return;
    const left = centredTabLeft(bar, tab);
    const instant = firstCentre.current || prefersReducedMotion();
    firstCentre.current = false;
    if (Math.abs(bar.scrollLeft - left) < 1) return;
    if (typeof bar.scrollTo === "function") bar.scrollTo({ left, behavior: instant ? "auto" : "smooth" });
    else bar.scrollLeft = left;
  }, [active]);

  function toggleTheme() {
    const next: MenuTheme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    try {
      window.localStorage.setItem(MENU_THEME_STORAGE_KEY, next);
    } catch {
      /* private mode: the choice lasts for this visit only */
    }
  }

  /** Shows another category, updates the address and brings the page top back into view. */
  function showCategory(slug: string) {
    if (!menu.categories.some((c) => c.slug === slug)) return;
    if (slug !== active) {
      setActive(slug);
      const path = menuCategoryPath(slug);
      if (window.location.pathname !== path) window.history.pushState(window.history.state, "", path);
    }
    const top = topRef.current;
    if (top && top.getBoundingClientRect().top < 0) {
      top.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
    }
  }

  const openPhoto = useCallback((item: PublicMenuItem, trigger: HTMLButtonElement) => {
    photoTrigger.current = trigger;
    setPhoto(item);
  }, []);

  const closePhoto = useCallback(() => {
    setPhoto(null);
    photoTrigger.current?.focus();
  }, []);

  const toLight = theme === "dark";
  const current = pickMenuCategory(menu.categories, active);
  const { previous, next } = current ? menuNeighbours(menu.categories, current.slug) : { previous: null, next: null };

  return (
    <div
      data-theme={theme}
      data-testid="menu-sheet"
      style={THEME_VARS[theme]}
      className="min-h-dvh bg-ink font-sans text-cream transition-colors duration-200"
    >
      <div className="relative mx-auto min-h-dvh max-w-[640px] px-[30px] pt-9 sm:px-10 sm:pt-11">
        <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 w-px bg-line-strong" />
        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 w-px bg-line-strong" />

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={toLight ? "Mudar para modo claro" : "Mudar para modo escuro"}
          title={toLight ? "Modo claro" : "Modo escuro"}
          className="absolute right-[22px] top-3 z-20 flex h-11 w-11 items-center justify-center rounded-full border border-line-strong text-cream transition hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:right-[26px] sm:top-3.5"
        >
          {toLight ? <Sun className="h-[18px] w-[18px]" aria-hidden /> : <Moon className="h-[18px] w-[18px]" aria-hidden />}
        </button>

        <header className="text-center">
          {theme === "light" ? (
            // White lettering on the logo: on light paper it sits in a dark seal.
            <span
              data-logo-medallion="header"
              className="mx-auto mb-4 inline-flex aspect-square h-20 w-20 items-center justify-center rounded-full bg-[#121216] p-3 shadow-sm ring-1 ring-black/15"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- small logo from media or /logo.png */}
              <img src={logoUrl} alt={brand.clubName} width={56} height={56} className="block h-full w-full object-contain" />
            </span>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- small logo from media or /logo.png
            <img src={logoUrl} alt={brand.clubName} width={56} height={56} className="mx-auto mb-4 block h-auto w-14" />
          )}
          <p className="m-0 text-[10.5px] font-semibold uppercase tracking-[0.24em] text-muted">
            {brand.associationName}
          </p>
          <h1 className="mt-2 font-display text-[64px] font-normal leading-[0.9] tracking-[0.06em] sm:text-[84px]">Ementa</h1>
          <div aria-hidden className="mx-auto mb-3 mt-4 h-0.5 w-8 bg-accent" />
          <p className="m-0 min-h-[1.25rem] text-[12.5px] text-muted" aria-live="polite">
            {updated ?? ""}
          </p>
        </header>

        <div ref={topRef} aria-hidden className="h-0" />

        {!current ? (
          <div className="mt-12 border-t border-line pt-10 text-center">
            <p className="m-0 text-base font-semibold">A ementa ainda está a ser preparada.</p>
            <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-muted">
              Volta daqui a pouco ou pergunta ao balcão o que há hoje.
            </p>
          </div>
        ) : (
          <>
            <nav
              ref={tabsRef}
              aria-label="Categorias da ementa"
              className="sticky top-0 z-10 -mx-4 mt-7 flex touch-pan-x gap-[22px] overflow-x-auto overflow-y-hidden overscroll-x-contain border-b border-line bg-ink px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {menu.categories.map((category) => {
                const isCurrent = current.slug === category.slug;
                return (
                  <a
                    key={category.id}
                    href={menuCategoryPath(category.slug)}
                    data-tab={category.slug}
                    aria-current={isCurrent ? "page" : undefined}
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                      e.preventDefault();
                      showCategory(category.slug);
                    }}
                    className={cn(
                      "flex h-[46px] shrink-0 items-center whitespace-nowrap border-b-2 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent",
                      isCurrent ? "border-accent text-cream" : "border-transparent text-muted hover:text-cream",
                    )}
                  >
                    {category.name}
                  </a>
                );
              })}
            </nav>

            <section
              key={current.id}
              id={`ementa-${current.slug}`}
              data-menu-category={current.slug}
              aria-labelledby={`ementa-${current.slug}-titulo`}
              className="pt-[34px]"
            >
              <h2
                id={`ementa-${current.slug}-titulo`}
                className="m-0 text-[11px] font-bold uppercase tracking-[0.22em] text-accent-bright"
              >
                {current.name}
              </h2>
              {current.subtitle ? <p className="mb-0 mt-1 text-[12.5px] text-muted">{current.subtitle}</p> : null}
              <ul className="m-0 mt-2.5 list-none p-0">
                {current.items.map((item) => (
                  <MenuRow key={item.id} item={item} compact={current.compact} onPhoto={openPhoto} />
                ))}
              </ul>
            </section>

            {previous || next ? (
              <nav aria-label="Mudar de categoria" className="mt-8 flex items-stretch justify-between gap-3 border-t border-line pt-3">
                {previous ? (
                  <a
                    href={menuCategoryPath(previous.slug)}
                    rel="prev"
                    aria-label={`Categoria anterior: ${previous.name}`}
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                      e.preventDefault();
                      showCategory(previous.slug);
                    }}
                    className="-ml-2 flex min-h-11 min-w-0 items-center gap-1.5 rounded-md px-2 text-[13px] font-semibold text-muted transition-colors hover:text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden />
                    <span className="truncate">{previous.name}</span>
                  </a>
                ) : (
                  <span />
                )}
                {next ? (
                  <a
                    href={menuCategoryPath(next.slug)}
                    rel="next"
                    aria-label={`Categoria seguinte: ${next.name}`}
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                      e.preventDefault();
                      showCategory(next.slug);
                    }}
                    className="-mr-2 flex min-h-11 min-w-0 items-center gap-1.5 rounded-md px-2 text-right text-[13px] font-semibold text-cream transition-colors hover:text-accent-bright focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <span className="truncate">{next.name}</span>
                    <ChevronRight className="h-4 w-4 shrink-0" aria-hidden />
                  </a>
                ) : (
                  <span />
                )}
              </nav>
            ) : null}
          </>
        )}

        <footer className="mt-10 border-t border-line pb-[max(2.25rem,env(safe-area-inset-bottom))] pt-7 text-center">
          {theme === "light" ? (
            <span
              data-logo-medallion="footer"
              className="mx-auto mb-3 inline-flex aspect-square h-12 w-12 items-center justify-center rounded-full bg-[#121216] p-2 ring-1 ring-black/15"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- same logo as the header */}
              <img src={logoUrl} alt="" width={32} height={32} className="block h-full w-full object-contain" />
            </span>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- same logo as the header
            <img src={logoUrl} alt="" width={32} height={32} className="mx-auto mb-3 block h-auto w-8 opacity-90" />
          )}
          <p className="m-0 text-xs leading-relaxed text-muted">{brand.associationName} · IVA incluído à taxa legal em vigor</p>
          <p className="m-0 text-xs leading-relaxed text-muted">Alergias ou intolerâncias? Informe-nos antes de pedir.</p>
          <Link
            href={backHref}
            className="mt-3 inline-flex min-h-11 items-center text-xs font-semibold text-cream underline decoration-line-strong underline-offset-[3px] hover:decoration-accent"
          >
            {backLabel}
          </Link>
        </footer>
      </div>

      {photo ? <PhotoLightbox item={photo} onClose={closePhoto} /> : null}
    </div>
  );
}
