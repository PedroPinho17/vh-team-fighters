import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { t, UI_COPY } from "./i18n";
import {
  HTML_LANG,
  isAdminPath,
  isPublicLocale,
  languageAlternates,
  PUBLIC_LOCALES,
  withLocaleCookie,
} from "./locale";
import { whatsappReserveUrl } from "./site-content";

function leafPaths(node: unknown, prefix = ""): string[] {
  if (typeof node === "string") return [prefix];
  if (node && typeof node === "object") {
    return Object.entries(node).flatMap(([key, value]) =>
      leafPaths(value, prefix ? `${prefix}.${key}` : key),
    );
  }
  return [prefix];
}

/** Walks UI_COPY and returns every node that should be a pt/en/es/fr pack but is not. */
function brokenPacks(node: unknown, prefix = ""): string[] {
  if (typeof node === "string") return [prefix];
  if (!node || typeof node !== "object") return [prefix];
  const keys = Object.keys(node);
  const looksLikePack = keys.some((key) => (PUBLIC_LOCALES as readonly string[]).includes(key));
  if (looksLikePack) {
    const record = node as Record<string, unknown>;
    const ok =
      keys.length === PUBLIC_LOCALES.length &&
      PUBLIC_LOCALES.every((locale) => typeof record[locale] === "string" && String(record[locale]).trim());
    return ok ? [] : [prefix];
  }
  return Object.entries(node).flatMap(([key, value]) =>
    brokenPacks(value, prefix ? `${prefix}.${key}` : key),
  );
}

describe("public dictionaries", () => {
  it("defines every phrase in exactly pt, en, es and fr, with no bare strings", () => {
    expect(brokenPacks(UI_COPY)).toEqual([]);
  });

  it("exposes the same keys in every language", () => {
    const reference = leafPaths(t("pt")).sort();
    expect(reference.length).toBeGreaterThan(150);
    for (const locale of PUBLIC_LOCALES) {
      expect(leafPaths(t(locale)).sort()).toEqual(reference);
    }
  });

  it("actually translates the page copy outside Portuguese", () => {
    for (const locale of ["en", "es", "fr"] as const) {
      const copy = t(locale);
      expect(copy.common.backHome).not.toBe(t("pt").common.backHome);
      expect(copy.common.skipToContent).not.toBe(t("pt").common.skipToContent);
      expect(copy.events.empty).not.toBe(t("pt").events.empty);
      expect(copy.gallery.close).not.toBe(t("pt").gallery.close);
      expect(copy.association.reserve).not.toBe(t("pt").association.reserve);
    }
  });
});

const SRC = path.resolve(__dirname, "..");
const PUBLIC_SOURCES = [
  path.join(SRC, "app", "(site)"),
  path.join(SRC, "app", "layout.tsx"),
  path.join(SRC, "components", "gallery-grid.tsx"),
  path.join(SRC, "components", "sponsor-strip.tsx"),
  path.join(SRC, "components", "enrollment-form.tsx"),
  path.join(SRC, "components", "enrollments-closed.tsx"),
  path.join(SRC, "components", "public-chat-widget.tsx"),
  path.join(SRC, "components", "site-header.tsx"),
  path.join(SRC, "components", "site-footer.tsx"),
];

function tsxFiles(entry: string): string[] {
  if (statSync(entry).isFile()) return [entry];
  return readdirSync(entry).flatMap((name) => tsxFiles(path.join(entry, name)));
}

describe("public pages use the dictionaries", () => {
  const files = PUBLIC_SOURCES.flatMap(tsxFiles).filter((file) => /\.tsx?$/.test(file));
  // Phrases that used to be hard-coded on public pages.
  const OLD_LITERALS = [
    "Voltar ao início",
    "Saltar para o conteúdo",
    "Em breve",
    "Ver todos",
    "Reservar / Confirmar",
    "Ainda sem",
    "Sem eventos publicados",
    "Fechar",
    "Adversário:",
    "Assistente VH Team Fighters",
  ];

  it("has no Portuguese UI literals or pt-PT date formatting", () => {
    expect(files.length).toBeGreaterThan(15);
    const offenders: string[] = [];
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      for (const literal of OLD_LITERALS) {
        if (source.includes(literal)) offenders.push(`${path.relative(SRC, file)}: ${literal}`);
      }
      if (/toLocale(Date|Time)?String\(\s*"pt-PT"/.test(source)) {
        offenders.push(`${path.relative(SRC, file)}: pt-PT date`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe("language URLs and cookies", () => {
  it("maps every locale to a BCP 47 html lang", () => {
    expect(HTML_LANG).toEqual({ pt: "pt-PT", en: "en-GB", es: "es-ES", fr: "fr-FR" });
  });

  it("builds hreflang alternates for all four languages plus x-default", () => {
    expect(languageAlternates("/eventos", "pt")).toEqual({
      canonical: "/eventos",
      languages: {
        "pt-PT": "/eventos?lang=pt",
        "en-GB": "/eventos?lang=en",
        "es-ES": "/eventos?lang=es",
        "fr-FR": "/eventos?lang=fr",
        "x-default": "/eventos",
      },
    });
    expect(languageAlternates("/", "fr").canonical).toBe("/?lang=fr");
  });

  it("accepts only the four public locales from ?lang", () => {
    expect(PUBLIC_LOCALES.every((locale) => isPublicLocale(locale))).toBe(true);
    expect(isPublicLocale("de")).toBe(false);
    expect(isPublicLocale("EN")).toBe(false);
    expect(isPublicLocale(null)).toBe(false);
  });

  it("replaces vh_locale in the forwarded cookie header and keeps the others", () => {
    expect(withLocaleCookie("a=1; vh_locale=pt; b=2", "fr")).toBe("a=1; b=2; vh_locale=fr");
    expect(withLocaleCookie(null, "en")).toBe("vh_locale=en");
    expect(withLocaleCookie("better-auth.session_token=x", "es")).toBe(
      "better-auth.session_token=x; vh_locale=es",
    );
  });

  it("keeps the back office in Portuguese", () => {
    expect(isAdminPath("/admin")).toBe(true);
    expect(isAdminPath("/admin/home")).toBe(true);
    expect(isAdminPath("/administracao")).toBe(false);
    expect(isAdminPath("/")).toBe(false);
  });

  it("writes the WhatsApp booking message in the visitor's language", () => {
    expect(whatsappReserveUrl("+351 912 345 678", "Noite de fado", t("en").association.whatsappMessage)).toBe(
      `https://wa.me/351912345678?text=${encodeURIComponent("Hello! I would like to book / confirm my place at: Noite de fado")}`,
    );
    expect(whatsappReserveUrl("912 345 678", "Jantar")).toContain(encodeURIComponent("Olá! Gostaria"));
  });
});
