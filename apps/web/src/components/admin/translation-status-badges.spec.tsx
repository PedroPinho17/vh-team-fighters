import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { TranslationStatusBadges } from "./translation-status-badges";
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
});
