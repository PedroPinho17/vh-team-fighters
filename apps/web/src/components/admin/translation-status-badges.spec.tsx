import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { TRANSLATION_BADGES_PLACEMENT_CLASS, TranslationStatusBadges } from "./translation-status-badges";
import type { EntityTranslationSummary } from "@/lib/content-translations";

const complete: EntityTranslationSummary = {
  en: "complete",
  es: "stale",
  fr: "missing",
  missingCount: 1,
  staleCount: 1,
};

describe("TranslationStatusBadges", () => {
  it("renders EN ES FR pills with accessible labels", () => {
    const html = renderToStaticMarkup(<TranslationStatusBadges summary={complete} />);
    expect(html).toContain("EN");
    expect(html).toContain("ES");
    expect(html).toContain("FR");
    expect(html).toContain('aria-label="EN: tradução completa; ES: tradução desatualizada; FR: tradução em falta"');
    expect(html).toContain('title="EN: tradução completa"');
  });

  it("hides empty locales and returns null when everything is empty", () => {
    const mixed = renderToStaticMarkup(
      <TranslationStatusBadges
        summary={{ en: "complete", es: "empty", fr: "empty", missingCount: 0, staleCount: 0 }}
      />,
    );
    expect(mixed).toContain("EN");
    expect(mixed).not.toContain(">ES<");
    expect(mixed).not.toContain(">FR<");

    expect(
      renderToStaticMarkup(
        <TranslationStatusBadges
          summary={{ en: "empty", es: "empty", fr: "empty", missingCount: 0, staleCount: 0 }}
        />,
      ),
    ).toBe("");
    expect(renderToStaticMarkup(<TranslationStatusBadges summary={null} />)).toBe("");
  });

  it("wraps pills in a focusable control when onClick is provided (safe inside buttons)", () => {
    const onClick = vi.fn();
    const html = renderToStaticMarkup(
      <TranslationStatusBadges summary={complete} onClick={onClick} />,
    );
    expect(html).toContain('role="button"');
    expect(html).toContain('tabindex="0"');
    expect(html).not.toContain("<button");
    expect(html).toContain("Abrir traduções");
  });

  describe("spacing from the row text", () => {
    const outerClass = (html: string) => html.match(/^<span[^>]*class="([^"]*)"/)?.[1] ?? "";

    it("inline: a left gap from sm, and its own line with a top gap on narrow screens", () => {
      for (const onClick of [undefined, vi.fn()]) {
        const cls = outerClass(
          renderToStaticMarkup(<TranslationStatusBadges summary={complete} placement="inline" onClick={onClick} />),
        );
        for (const c of ["sm:ml-2", "sm:align-middle", "sm:inline-flex", "mt-1", "sm:mt-0", "flex"]) {
          expect(cls.split(" ")).toContain(c);
        }
      }
    });

    it("below (default): own line with a small top gap, no left gap", () => {
      for (const onClick of [undefined, vi.fn()]) {
        const cls = outerClass(renderToStaticMarkup(<TranslationStatusBadges summary={complete} onClick={onClick} />));
        expect(cls.split(" ")).toContain("mt-1");
        expect(cls).not.toMatch(/\bml-2\b/);
      }
    });

    it("bare: no spacing of its own (the parent spaces it)", () => {
      const cls = outerClass(renderToStaticMarkup(<TranslationStatusBadges summary={complete} placement="bare" />));
      expect(cls).toBe("inline-flex flex-wrap items-center gap-1");
      expect(TRANSLATION_BADGES_PLACEMENT_CLASS.bare).toBe("");
    });

    it("keeps the pills and the 44px touch target on the inner element", () => {
      const html = renderToStaticMarkup(
        <TranslationStatusBadges summary={complete} placement="inline" onClick={vi.fn()} />,
      );
      expect(html).toContain("min-h-11 min-w-11");
      expect(html).toContain("focus-visible:outline-accent");
    });
  });
});
