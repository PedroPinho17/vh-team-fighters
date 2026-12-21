import { LANG_QUERY, localeCookieValue, PUBLIC_LOCALES, type PublicLocale } from "./locale";

/** Each language is listed by its own name, as visitors look for it. */
export const LANGUAGE_NAMES: Record<PublicLocale, string> = {
  pt: "Português",
  en: "English",
  es: "Español",
  fr: "Français",
};

export type LanguageMenuState = { open: boolean; activeIndex: number };

export type LanguageMenuResult = LanguageMenuState & {
  /** select: choose the active option; close: closed and focus goes back to the button. */
  action?: "select" | "close";
  /** True when the key was handled (the caller then prevents the default). */
  handled: boolean;
};

export function localeIndex(locale: PublicLocale): number {
  return Math.max(0, PUBLIC_LOCALES.indexOf(locale));
}

/**
 * Keyboard behaviour of the language listbox (WAI-ARIA "select-only combobox"):
 * on the closed button Enter, Space and the arrows open it on the current language;
 * when open the arrows, Home and End move, Enter or Space choose, Escape closes,
 * Tab closes without stealing focus.
 */
export function languageMenuKey(
  state: LanguageMenuState,
  key: string,
  current: PublicLocale,
  count = PUBLIC_LOCALES.length,
): LanguageMenuResult {
  const last = count - 1;
  if (!state.open) {
    if (key === "Enter" || key === " " || key === "ArrowDown" || key === "ArrowUp") {
      return { open: true, activeIndex: localeIndex(current), handled: true };
    }
    return { ...state, handled: false };
  }
  switch (key) {
    case "ArrowDown":
      return { open: true, activeIndex: state.activeIndex >= last ? 0 : state.activeIndex + 1, handled: true };
    case "ArrowUp":
      return { open: true, activeIndex: state.activeIndex <= 0 ? last : state.activeIndex - 1, handled: true };
    case "Home":
      return { open: true, activeIndex: 0, handled: true };
    case "End":
      return { open: true, activeIndex: last, handled: true };
    case "Enter":
    case " ":
      return { open: false, activeIndex: state.activeIndex, action: "select", handled: true };
    case "Escape":
      return { open: false, activeIndex: state.activeIndex, action: "close", handled: true };
    case "Tab":
      return { open: false, activeIndex: state.activeIndex, handled: false };
    default:
      return { ...state, handled: false };
  }
}

/** How often a pending language change is retried (see retryWhilePending). */
export const LANGUAGE_RETRY_MS = 100;

/**
 * Calls `retry` until the returned function is called. React can miss the signal that the new
 * page arrived: the transition then stays suspended with nothing scheduled, and the old language
 * stays on screen (seen on the homepage, whose <Suspense> is already revealed). Any state update
 * makes React try the pending transition again, so the selector keeps making a small one.
 */
export function retryWhilePending(
  retry: () => void,
  timers: Pick<typeof globalThis, "setInterval" | "clearInterval"> = globalThis,
): () => void {
  const id = timers.setInterval(retry, LANGUAGE_RETRY_MS);
  return () => timers.clearInterval(id);
}

export type LanguageChangeDeps = {
  setCookie: (value: string) => void;
  /** Runs the router call, so the caller can follow it until the new page is on screen. */
  transition: (run: () => void) => void;
  refresh: () => void;
  replace: (href: string) => void;
  pathname: string;
  search: string;
};

/**
 * Remembers the language in vh_locale and re-renders the current page.
 * A `?lang=` in the URL would pin the old language, so it is dropped first (replace). The
 * refresh is still needed after it: replace keeps the layouts (menu, footer, `<html lang>`)
 * already in the browser and only fetches the page. Returns false when nothing changed.
 */
export function changeLanguage(
  next: PublicLocale,
  current: PublicLocale,
  deps: LanguageChangeDeps,
): boolean {
  if (next === current) return false;
  deps.setCookie(localeCookieValue(next));
  const params = new URLSearchParams(deps.search);
  if (params.has(LANG_QUERY)) {
    params.delete(LANG_QUERY);
    const query = params.toString();
    const href = query ? `${deps.pathname}?${query}` : deps.pathname;
    deps.transition(() => {
      deps.replace(href);
      deps.refresh();
    });
  } else {
    deps.transition(() => deps.refresh());
  }
  return true;
}
