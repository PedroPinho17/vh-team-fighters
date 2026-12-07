import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { assertNextFontManifest } from "../../../../scripts/check-next-font-manifest.lib.mjs";

describe("assertNextFontManifest", () => {
  const temps: string[] = [];

  afterEach(() => {
    for (const dir of temps.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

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

  it("fails when app has fewer than two unique preloaded woff2", () => {
    expect(() =>
      assertNextFontManifest({
        pages: {},
        app: { "app/layout": ["static/media/only-one.p.woff2"] },
        appUsingSizeAdjust: false,
        pagesUsingSizeAdjust: false,
      }),
    ).toThrow(/≥2 unique preloaded/);
  });

  it("fails when the same file is listed under two app entries (only one unique)", () => {
    expect(() =>
      assertNextFontManifest({
        pages: {},
        app: {
          "app/layout": ["static/media/same.p.woff2"],
          "app/page": ["static/media/same.p.woff2"],
        },
        appUsingSizeAdjust: false,
        pagesUsingSizeAdjust: false,
      }),
    ).toThrow(/≥2 unique preloaded/);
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
    ).toThrow(/≥2 unique preloaded/);
  });

  it("fails when a listed preloaded file is missing on disk", () => {
    const root = mkdtempSync(join(tmpdir(), "vh-font-manifest-"));
    temps.push(root);
    mkdirSync(join(root, "static", "media"), { recursive: true });
    writeFileSync(join(root, "static", "media", "only-a.p.woff2"), "wOF2");
    // only-b.p.woff2 intentionally absent

    expect(() =>
      assertNextFontManifest(
        {
          pages: {},
          app: {
            "app/layout": [
              "static/media/only-a.p.woff2",
              "static/media/only-b.p.woff2",
            ],
          },
          appUsingSizeAdjust: false,
          pagesUsingSizeAdjust: false,
        },
        root,
      ),
    ).toThrow(/missing font file/);
  });
});
