import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { dictionaryPacks, navLabel, t } from "./i18n";
import {
  PUBLIC_LOCALES,
  appendPublicLang,
  localeCookieValue,
  parseLocale,
  readLocaleFromCookieHeader,
} from "./locale";
import { DEFAULT_NAV_LINKS } from "./site-content";
import {
  LANGUAGE_SWITCHER_PX,
  LANGUAGE_TOUCH_PX,
  desktopNavBreakpoint,
  drawerLanguageRowPx,
  estimateNavWidth,
  mobileHeaderFits,
} from "./nav-layout";

describe("public dictionary", () => {
  it("has a non-empty string in pt, en, es and fr for every UI phrase", () => {
    const packs = dictionaryPacks();
    expect(packs.length).toBeGreaterThan(40);
    for (const row of packs) {
      for (const locale of PUBLIC_LOCALES) {
        expect(row[locale].trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("translates the default nav and the chat launcher", () => {
    expect(t("en").nav["/horarios"]).toBe("Schedule");
    expect(t("es").nav["/noticias"]).toBe("Noticias");
    expect(t("fr").nav["/eventos"]).toBe("Événements");
    expect(t("pt").chat.title).toBe("Dúvidas");
    expect(t("en").chat.title).toBe("Questions");
    expect(t("es").chat.title).toBe("Dudas");
    expect(t("fr").chat.title).toBe("Questions");
  });

  it("keeps a custom CMS label and translates the Portuguese default", () => {
    expect(navLabel("/horarios", "Horários", "en")).toBe("Schedule");
    expect(navLabel("/horarios", "Aulas", "en")).toBe("Aulas");
  });
});

describe("vh_locale cookie", () => {
  it("parses the four locales and falls back to Portuguese", () => {
    expect(parseLocale("en")).toBe("en");
    expect(parseLocale(" ES ")).toBe("es");
    expect(parseLocale("fr")).toBe("fr");
    expect(parseLocale("de")).toBe("pt");
    expect(parseLocale(undefined)).toBe("pt");
    expect(readLocaleFromCookieHeader("theme=dark; vh_locale=fr; other=1")).toBe("fr");
    expect(readLocaleFromCookieHeader("vh_locale=xx")).toBe("pt");
    expect(readLocaleFromCookieHeader(null)).toBe("pt");
  });

  it("writes a year-long SameSite=Lax cookie and appends lang once", () => {
    expect(localeCookieValue("es")).toBe("vh_locale=es; Path=/; Max-Age=31536000; SameSite=Lax");
    expect(appendPublicLang("/api/public/home", "en")).toBe("/api/public/home?lang=en");
    expect(appendPublicLang("/api/public/people?role=FIGHTER", "fr")).toBe(
      "/api/public/people?role=FIGHTER&lang=fr",
    );
    expect(appendPublicLang("/api/public/home?lang=es", "en")).toBe("/api/public/home?lang=es");
    expect(appendPublicLang("/api/admin/pages", "en")).toBe("/api/admin/pages");
  });
});

describe("header language switcher", () => {
  const header = readFileSync(path.join(__dirname, "../components/site-header.tsx"), "utf8");

  it("renders PT EN ES FR without flag emojis and refreshes after the cookie", () => {
    expect(header).toMatch(/PUBLIC_LOCALES\.map/);
    expect(header).toMatch(/localeCookieValue/);
    expect(header).toMatch(/router\.refresh\(\)/);
    expect(header).toMatch(/min-h-11/);
    expect(header).toMatch(/gap-2/);
    expect(header).not.toMatch(/🇵🇹|🇬🇧|🇪🇸|🇫🇷/);
  });

  it("keeps the default nav inside 1280px and 1440px and the bar inside 375px", () => {
    for (const locale of PUBLIC_LOCALES) {
      const labels = DEFAULT_NAV_LINKS.map((link) => navLabel(link.href, link.label, locale));
      const needed = estimateNavWidth(labels) + LANGUAGE_SWITCHER_PX;
      const breakpoint = desktopNavBreakpoint(labels, LANGUAGE_SWITCHER_PX);
      const room = breakpoint === "lg" ? 1024 - 40 : 1280 - 40;
      if (breakpoint === "never") {
        expect(needed).toBeGreaterThan(1280 - 40);
      } else {
        expect(needed).toBeLessThanOrEqual(room);
        expect(needed).toBeLessThanOrEqual(1440 - 40);
      }
    }
    expect(mobileHeaderFits(375)).toBe(true);
  });

  it("gives the drawer language buttons full 44px touch targets that fit 375px", () => {
    const header = readFileSync(path.resolve(__dirname, "../components/site-header.tsx"), "utf8");
    expect(LANGUAGE_TOUCH_PX).toBeGreaterThanOrEqual(44);
    expect(header).toMatch(/h-11 min-w-11/);
    expect(header).toContain('<LanguageSwitcher locale={locale} variant="touch" />');
    // The compact switcher in the bar follows the desktop-nav breakpoint only.
    expect(header).toMatch(/<div className=\{layout\.nav\}>\s*<LanguageSwitcher locale=\{locale\} \/>/);
    expect(drawerLanguageRowPx()).toBeLessThanOrEqual(375 - 40);
  });
});
