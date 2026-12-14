import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  changeLanguage,
  LANGUAGE_NAMES,
  languageMenuKey,
  type LanguageChangeDeps,
} from "@/lib/language-select";
import { LanguageListbox, LanguageSelect } from "./language-select";

vi.mock("next/navigation", () => ({
  usePathname: () => "/eventos",
  useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }),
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
      refresh: () => calls.push("refresh"),
      replace: (href) => calls.push(`replace:${href}`),
    };
  }

  it("stores vh_locale and refreshes the current page", () => {
    const d = deps();
    expect(changeLanguage("fr", "pt", d)).toBe(true);
    expect(d.calls).toEqual(["cookie:vh_locale=fr; Path=/; Max-Age=31536000; SameSite=Lax", "refresh"]);
  });

  it("drops a ?lang= that would pin the old language, keeping the other parameters", () => {
    const d = deps("?lang=en&page=2");
    changeLanguage("es", "en", d);
    expect(d.calls).toEqual([
      "cookie:vh_locale=es; Path=/; Max-Age=31536000; SameSite=Lax",
      "replace:/noticias/abertura?page=2",
    ]);
    const only = deps("?lang=en");
    changeLanguage("pt", "en", only);
    expect(only.calls.at(-1)).toBe("replace:/noticias/abertura");
  });

  it("does nothing when the current language is chosen again", () => {
    const d = deps();
    expect(changeLanguage("pt", "pt", d)).toBe(false);
    expect(d.calls).toEqual([]);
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
