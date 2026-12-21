"use client";

import {
  useCallback,
  useEffect,
  useId,
  useReducer,
  useRef,
  useState,
  useTransition,
  type KeyboardEvent,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { Check, ChevronDown } from "lucide-react";
import { LanguageFlag } from "@/components/language-flags";
import { PUBLIC_LOCALES, type PublicLocale } from "@/lib/locale";
import {
  changeLanguage,
  LANGUAGE_NAMES,
  languageMenuKey,
  localeIndex,
  retryWhilePending,
  type LanguageMenuState,
} from "@/lib/language-select";
import { cn } from "@/lib/utils";

const FOCUS_RING =
  "outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ink";

type ListboxProps = {
  id: string;
  locale: PublicLocale;
  activeIndex: number;
  label: string;
  /** compact: floating panel under the header button; full: in the mobile drawer flow. */
  variant: "compact" | "full";
  onChoose: (code: PublicLocale) => void;
  onHover: (index: number) => void;
  onKeyDown?: (e: KeyboardEvent<HTMLUListElement>) => void;
  listRef?: React.Ref<HTMLUListElement>;
};

export function languageOptionId(listboxId: string, code: PublicLocale): string {
  return `${listboxId}-${code}`;
}

/** The open panel: flag, bold code and native name; the current language has a red bar and a check. */
export function LanguageListbox({
  id,
  locale,
  activeIndex,
  label,
  variant,
  onChoose,
  onHover,
  onKeyDown,
  listRef,
}: ListboxProps) {
  return (
    <ul
      ref={listRef}
      id={id}
      role="listbox"
      tabIndex={-1}
      aria-label={label}
      aria-activedescendant={languageOptionId(id, PUBLIC_LOCALES[activeIndex] ?? locale)}
      onKeyDown={onKeyDown}
      className={cn(
        "z-50 overflow-hidden rounded-xl border border-line-strong bg-panel p-2 shadow-xl shadow-black/50",
        FOCUS_RING,
        variant === "compact" ? "absolute right-0 top-full mt-2 w-52" : "mt-2 w-full",
      )}
    >
      {PUBLIC_LOCALES.map((code, index) => {
        const selected = code === locale;
        const active = index === activeIndex;
        return (
          <li
            key={code}
            id={languageOptionId(id, code)}
            role="option"
            aria-selected={selected}
            data-active={active || undefined}
            lang={code}
            onClick={() => onChoose(code)}
            onMouseMove={() => onHover(index)}
            className={cn(
              "flex min-h-11 cursor-pointer select-none items-center gap-3 rounded-lg border-l-2 px-3 text-sm transition-colors",
              selected ? "border-accent text-cream" : "border-transparent text-cream/80",
              active && "bg-panel-2 text-cream",
            )}
          >
            <LanguageFlag locale={code} />
            <span className="w-6 font-bold uppercase tracking-wide">{code}</span>
            <span className="flex-1">{LANGUAGE_NAMES[code]}</span>
            {selected && <Check aria-hidden className="h-4 w-4 text-accent-bright" />}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Language selector: a button (flag, code, chevron) opening a listbox of the four
 * languages. Choosing one stores vh_locale and re-renders the current page.
 */
export function LanguageSelect({
  locale,
  label,
  variant = "compact",
}: {
  locale: PublicLocale;
  /** «Idioma» in the page language (from the server: keeps the dictionary out of the browser). */
  label: string;
  variant?: "compact" | "full";
}) {
  const router = useRouter();
  const pathname = usePathname();
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [menu, setMenu] = useState<LanguageMenuState>({ open: false, activeIndex: localeIndex(locale) });
  // Pending from the choice until the page in the new language is on screen.
  const [changing, startChange] = useTransition();
  const [, retry] = useReducer((n: number) => n + 1, 0);

  const close = useCallback((returnFocus: boolean) => {
    setMenu((m) => ({ ...m, open: false }));
    if (returnFocus) buttonRef.current?.focus();
  }, []);

  const choose = useCallback(
    (code: PublicLocale) => {
      close(true);
      changeLanguage(code, locale, {
        setCookie: (value) => {
          document.cookie = value;
        },
        transition: startChange,
        refresh: () => router.refresh(),
        replace: (href) => router.replace(href, { scroll: false }),
        pathname,
        search: window.location.search,
      });
    },
    [close, locale, pathname, router],
  );

  useEffect(() => (changing ? retryWhilePending(retry) : undefined), [changing]);

  // Focus moves into the list when it opens, so the arrow keys work straight away.
  useEffect(() => {
    if (menu.open) listRef.current?.focus();
  }, [menu.open]);

  // A click or tap anywhere else closes it (focus stays where the user put it).
  useEffect(() => {
    if (!menu.open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [menu.open, close]);

  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    const next = languageMenuKey(menu, e.key, locale);
    if (next.handled) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (next.action === "select") {
      choose(PUBLIC_LOCALES[next.activeIndex] ?? locale);
      return;
    }
    setMenu({ open: next.open, activeIndex: next.activeIndex });
    if (next.action === "close") buttonRef.current?.focus();
  };

  const full = variant === "full";
  return (
    <div ref={rootRef} className={cn("relative", full ? "w-full" : "shrink-0")}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={menu.open}
        aria-controls={menu.open ? listboxId : undefined}
        // The name contains the visible text («PT», «PT Português»): label-in-name (WCAG 2.5.3).
        aria-label={`${label}: ${locale.toUpperCase()} ${LANGUAGE_NAMES[locale]}`}
        onClick={() =>
          setMenu((m) => ({ open: !m.open, activeIndex: localeIndex(locale) }))
        }
        onKeyDown={onKey}
        className={cn(
          "inline-flex items-center gap-2 rounded-md border bg-ink/80 text-sm text-cream transition-colors hover:border-line-strong hover:bg-panel",
          menu.open ? "border-accent" : "border-line",
          full ? "h-12 w-full px-4" : "h-11 px-3",
          FOCUS_RING,
        )}
      >
        <LanguageFlag locale={locale} />
        <span className="font-bold uppercase tracking-wide">{locale}</span>
        {full && <span className="flex-1 text-left text-cream/80">{LANGUAGE_NAMES[locale]}</span>}
        <ChevronDown
          aria-hidden
          className={cn("h-4 w-4 text-cream/70 transition-transform", menu.open && "rotate-180")}
        />
      </button>
      {menu.open && (
        <LanguageListbox
          id={listboxId}
          locale={locale}
          activeIndex={menu.activeIndex}
          label={label}
          variant={variant}
          onChoose={choose}
          onHover={(index) => setMenu((m) => ({ ...m, activeIndex: index }))}
          onKeyDown={onKey}
          listRef={listRef}
        />
      )}
    </div>
  );
}
