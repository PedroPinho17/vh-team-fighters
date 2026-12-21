import { describe, expect, it } from "vitest";
import { detectLocaleFromAcceptLanguage, isCrawlerUserAgent } from "./locale";

describe("detectLocaleFromAcceptLanguage", () => {
  it.each([
    ["fr-FR,fr;q=0.9,en;q=0.8", "fr"],
    ["pt-BR,pt;q=0.9", "pt"],
    ["es-ES", "es"],
    ["es-MX,es;q=0.9", "es"],
    ["en-GB", "en"],
    ["de-DE,en;q=0.7", "en"],
    ["de-DE,de;q=0.9", "pt"],
  ])("%s -> %s", (header, locale) => {
    expect(detectLocaleFromAcceptLanguage(header)).toBe(locale);
  });

  it("picks the highest q-value, not the first entry", () => {
    expect(detectLocaleFromAcceptLanguage("en;q=0.5,fr;q=0.8,es;q=0.3")).toBe("fr");
  });

  it("keeps the header order on ties and treats a missing q as 1", () => {
    expect(detectLocaleFromAcceptLanguage("es,fr")).toBe("es");
    expect(detectLocaleFromAcceptLanguage("fr;q=0.9,EN-us")).toBe("en");
  });

  it("ignores q=0, out-of-range and invalid q-values", () => {
    expect(detectLocaleFromAcceptLanguage("en;q=0,fr;q=0.1")).toBe("fr");
    expect(detectLocaleFromAcceptLanguage("en;q=2")).toBe("pt");
    expect(detectLocaleFromAcceptLanguage("en;q=abc")).toBe("pt");
  });

  it("falls back to Portuguese on empty, missing, wildcard or malformed headers", () => {
    for (const header of [undefined, null, "", "*", ";;,,", "zz-ZZ", "-en", " ; q=1"]) {
      expect(detectLocaleFromAcceptLanguage(header)).toBe("pt");
    }
  });
});

describe("isCrawlerUserAgent", () => {
  it("recognises search engines and link previews", () => {
    for (const ua of [
      "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
      "facebookexternalhit/1.1",
      "WhatsApp/2.23",
      "DuckDuckBot/1.1",
    ]) {
      expect(isCrawlerUserAgent(ua)).toBe(true);
    }
  });

  it("does not flag ordinary browsers or a missing header", () => {
    expect(
      isCrawlerUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36"),
    ).toBe(false);
    expect(isCrawlerUserAgent(null)).toBe(false);
  });
});
