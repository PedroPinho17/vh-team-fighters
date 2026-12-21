// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  changeLanguage,
  LANGUAGE_NAMES,
  languageMenuKey,
  LANGUAGE_RETRY_MS,
  retryWhilePending,
  type LanguageChangeDeps,
} from "@/lib/language-select";
import { LanguageListbox, LanguageSelect } from "./language-select";

const router = vi.hoisted(() => ({ refresh: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/eventos",
  useRouter: () => router,
}));

const closed = { open: false, activeIndex: 0 };

describe("language selector keyboard", () => {
  it("opens on Enter, Space and the arrows, on the current language", () => {
    for (const key of ["Enter", " ", "ArrowDown", "ArrowUp"]) {
      expect(languageMenuKey(closed, key, "es")).toMatchObject({ open: true, activeIndex: 2, handled: true });
    }
    expect(languageMenuKey(closed, "a", "es")).toMatchObject({ open: false, handled: false });
  });

  it("moves with the arrows (wrapping), Home and End", () => {
    const open = { open: true, activeIndex: 0 };
    expect(languageMenuKey(open, "ArrowDown", "pt").activeIndex).toBe(1);
    expect(languageMenuKey({ open: true, activeIndex: 3 }, "ArrowDown", "pt").activeIndex).toBe(0);
    expect(languageMenuKey(open, "ArrowUp", "pt").activeIndex).toBe(3);
    expect(languageMenuKey({ open: true, activeIndex: 2 }, "Home", "pt").activeIndex).toBe(0);
    expect(languageMenuKey(open, "End", "pt").activeIndex).toBe(3);
  });

  it("chooses with Enter or Space and closes with Escape (focus back on the button)", () => {
    const open = { open: true, activeIndex: 3 };
    expect(languageMenuKey(open, "Enter", "pt")).toMatchObject({ open: false, action: "select", activeIndex: 3 });
    expect(languageMenuKey(open, " ", "pt")).toMatchObject({ open: false, action: "select" });
    expect(languageMenuKey(open, "Escape", "pt")).toMatchObject({ open: false, action: "close", handled: true });
    // Tab closes but lets the browser move focus on.
    expect(languageMenuKey(open, "Tab", "pt")).toMatchObject({ open: false, handled: false });
    expect(languageMenuKey(open, "Tab", "pt").action).toBeUndefined();
  });
});

describe("changing language", () => {
  function deps(search = ""): LanguageChangeDeps & { calls: string[] } {
    const calls: string[] = [];
    return {
      calls,
      pathname: "/noticias/abertura",
      search,
      setCookie: (value) => calls.push(`cookie:${value}`),
      transition: (run) => {
        calls.push("transition");
        run();
      },
      refresh: () => calls.push("refresh"),
      replace: (href) => calls.push(`replace:${href}`),
    };
  }

  it("stores vh_locale and refreshes the current page", () => {
    const d = deps();
    expect(changeLanguage("fr", "pt", d)).toBe(true);
    expect(d.calls).toEqual(["cookie:vh_locale=fr; Path=/; Max-Age=31536000; SameSite=Lax", "transition", "refresh"]);
  });

  it("drops a ?lang= that would pin the old language, keeping the other parameters", () => {
    const d = deps("?lang=en&page=2");
    changeLanguage("es", "en", d);
    expect(d.calls).toEqual([
      "cookie:vh_locale=es; Path=/; Max-Age=31536000; SameSite=Lax",
      "transition",
      "replace:/noticias/abertura?page=2",
      // After replace: the layouts (menu, <html lang>) only change with a refresh.
      "refresh",
    ]);
    const only = deps("?lang=en");
    changeLanguage("pt", "en", only);
    expect(only.calls.slice(-2)).toEqual(["replace:/noticias/abertura", "refresh"]);
  });

  it("does nothing when the current language is chosen again", () => {
    const d = deps();
    expect(changeLanguage("pt", "pt", d)).toBe(false);
    expect(d.calls).toEqual([]);
  });
});

describe("pending language change", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("retries until it is stopped", () => {
    const retry = vi.fn();
    const stop = retryWhilePending(retry);
    vi.advanceTimersByTime(LANGUAGE_RETRY_MS * 3);
    expect(retry).toHaveBeenCalledTimes(3);
    stop();
    vi.advanceTimersByTime(LANGUAGE_RETRY_MS * 3);
    expect(retry).toHaveBeenCalledTimes(3);
  });
});

describe("choosing a language in the selector", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    window.history.replaceState(null, "", "/");
    document.cookie = "vh_locale=; Path=/; Max-Age=0";
  });

  function chooseEnglish() {
    render(<LanguageSelect locale="pt" label="Idioma" />);
    fireEvent.click(screen.getByRole("button", { name: /^Idioma: PT/ }));
    fireEvent.click(screen.getByRole("option", { name: /English/ }));
  }

  it("stores the cookie, refreshes once and closes the list", () => {
    chooseEnglish();
    expect(document.cookie).toContain("vh_locale=en");
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(router.replace).not.toHaveBeenCalled();
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("drops ?lang= from the URL keeping the scroll position, then refreshes", () => {
    window.history.replaceState(null, "", "/eventos?lang=pt&page=2");
    chooseEnglish();
    expect(router.replace).toHaveBeenCalledExactlyOnceWith("/eventos?page=2", { scroll: false });
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(router.replace.mock.invocationCallOrder[0]).toBeLessThan(router.refresh.mock.invocationCallOrder[0]!);
  });
});

describe("language selector markup", () => {
  it("renders a listbox button with the flag, code and chevron", () => {
    const html = renderToStaticMarkup(<LanguageSelect locale="fr" label="Langue" />);
    expect(html).toContain('aria-haspopup="listbox"');
    expect(html).toContain('aria-expanded="false"');
    // The accessible name contains the visible code (label-in-name).
    expect(html).toContain('aria-label="Langue: FR Français"');
    expect(html).toContain('data-flag="fr"');
    expect(html).toMatch(/>fr</);
    expect(html).toContain("focus-visible:ring-accent");
    expect(html).not.toMatch(/🇵🇹|🇬🇧|🇪🇸|🇫🇷/u);
  });

  it("lists flag, bold code and native name and marks only the active language", () => {
    const html = renderToStaticMarkup(
      <LanguageListbox
        id="lang"
        locale="es"
        activeIndex={0}
        label="Idioma"
        variant="compact"
        onChoose={() => {}}
        onHover={() => {}}
      />,
    );
    for (const code of ["pt", "en", "es", "fr"] as const) {
      expect(html).toContain(`data-flag="${code}"`);
      expect(html).toContain(LANGUAGE_NAMES[code]);
    }
    expect(html.match(/aria-selected="true"/g)).toHaveLength(1);
    const active = html.slice(html.indexOf('id="lang-es"'), html.indexOf('id="lang-fr"'));
    expect(active).toContain('aria-selected="true"');
    expect(active).toContain("border-accent");
    expect(active).toContain("lucide-check");
    const other = html.slice(html.indexOf('id="lang-pt"'), html.indexOf('id="lang-en"'));
    expect(other).toContain('aria-selected="false"');
    expect(other).not.toContain("lucide-check");
    expect(html).toContain('aria-activedescendant="lang-pt"');
    expect(html).toContain("font-bold");
    expect(html).toContain("rounded-xl");
    expect(html).toContain("rounded-lg");
    expect(html).toContain("p-2");
  });
});
