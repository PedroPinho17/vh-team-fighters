import { describe, expect, it } from "vitest";
import { assertNextFontManifest } from "../../../../scripts/check-next-font-manifest.lib.mjs";

describe("assertNextFontManifest", () => {
  it("accepts a fixture with two preloaded .p.woff2 under app", () => {
    const result = assertNextFontManifest({
      pages: {},
      app: {
        "app/layout": [
          "static/media/bebas-neue-latin-400-normal.p.woff2",
          "static/media/dm-sans-latin-wght-normal-s.p.woff2",
        ],
        "app/page": [],
      },
      appUsingSizeAdjust: true,
      pagesUsingSizeAdjust: false,
    });
    expect(result.preloadedWoff2).toHaveLength(2);
  });

  it("fails when app has fewer than two preloaded woff2", () => {
    expect(() =>
      assertNextFontManifest({
        pages: {},
        app: { "app/layout": ["static/media/only-one.p.woff2"] },
        appUsingSizeAdjust: false,
        pagesUsingSizeAdjust: false,
      }),
    ).toThrow(/≥2 preloaded/);
  });

  it("ignores non-preloaded .woff2 (no .p. suffix)", () => {
    expect(() =>
      assertNextFontManifest({
        pages: {},
        app: {
          "app/layout": ["static/media/a.woff2", "static/media/b.woff2"],
        },
        appUsingSizeAdjust: false,
        pagesUsingSizeAdjust: false,
      }),
    ).toThrow(/≥2 preloaded/);
  });
});
