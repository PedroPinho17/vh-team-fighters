import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/** apps/web/src/fonts, resolved from this file (not from process.cwd()). */
const FONTS_DIR = dirname(fileURLToPath(import.meta.url));
const SRC_DIR = join(FONTS_DIR, "..");
const WEB_ROOT = join(SRC_DIR, "..");
const PUBLIC_DIR = join(WEB_ROOT, "public");
const SELF = fileURLToPath(import.meta.url);

/** import … from "next/font/google", import("next/font/google"), require("next/font/google"). */
const GOOGLE_FONT_IMPORT =
  /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)["']next\/font\/google["']/;

const GOOGLE_FONT_HOST = /fonts\.(googleapis|gstatic)\.com/;

function walkFiles(
  dir: string,
  pred: (name: string) => boolean,
  out: string[] = [],
): string[] {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walkFiles(full, pred, out);
    else if (pred(name) && full !== SELF) out.push(full);
  }
  return out;
}

function sourceFiles(dir: string): string[] {
  return walkFiles(dir, (name) => /\.(c|m)?(t|j)sx?$/.test(name));
}

describe("self-hosted fonts", () => {
  it("the import matcher recognises every way of loading next/font/google", () => {
    expect(GOOGLE_FONT_IMPORT.test(`import { DM_Sans } from "next/font/google";`)).toBe(true);
    expect(GOOGLE_FONT_IMPORT.test(`import {Bebas_Neue} from 'next/font/google'`)).toBe(true);
    expect(GOOGLE_FONT_IMPORT.test(`const f = await import("next/font/google");`)).toBe(true);
    expect(GOOGLE_FONT_IMPORT.test(`const f = require('next/font/google');`)).toBe(true);
    expect(GOOGLE_FONT_IMPORT.test(`import localFont from "next/font/local";`)).toBe(false);
  });

  it("no file under apps/web/src imports next/font/google", () => {
    const files = sourceFiles(SRC_DIR);
    expect(files.length).toBeGreaterThan(50);
    const offenders = files
      .filter((file) => GOOGLE_FONT_IMPORT.test(readFileSync(file, "utf8")))
      .map((file) => relative(SRC_DIR, file).replace(/\\/g, "/"));
    expect(offenders).toEqual([]);
  });

  it("no CSS, next.config or public asset references Google Fonts hosts or next/font/google", () => {
    const cssFiles = walkFiles(SRC_DIR, (name) => name.endsWith(".css"));
    const configFiles = readdirSync(WEB_ROOT)
      .filter((n) => n.startsWith("next.config."))
      .map((n) => join(WEB_ROOT, n));
    const publicFiles = walkFiles(
      PUBLIC_DIR,
      (name) => name.endsWith(".js") || name.endsWith(".json"),
    );
    const scanned = [...cssFiles, ...configFiles, ...publicFiles];
    expect(scanned.length).toBeGreaterThan(0);
    const offenders: string[] = [];
    for (const file of scanned) {
      const text = readFileSync(file, "utf8");
      if (GOOGLE_FONT_HOST.test(text) || GOOGLE_FONT_IMPORT.test(text)) {
        offenders.push(relative(WEB_ROOT, file).replace(/\\/g, "/"));
      }
    }
    expect(offenders).toEqual([]);
  });

  it("ships every font file it loads, with the OFL licences", () => {
    const index = readFileSync(join(FONTS_DIR, "index.ts"), "utf8");
    const paths = [...index.matchAll(/path:\s*"\.\/([^"]+\.woff2)"/g)].map((m) => m[1]);
    expect(paths.sort()).toEqual([
      "bebas-neue-latin-400-normal.woff2",
      "bebas-neue-latin-ext-400-normal.woff2",
      "dm-sans-latin-ext-wght-normal.woff2",
      "dm-sans-latin-wght-normal.woff2",
    ]);
    for (const file of paths) {
      const bytes = readFileSync(join(FONTS_DIR, file));
      expect(bytes.subarray(0, 4).toString("latin1"), file).toBe("wOF2");
    }
    for (const licence of ["OFL-BebasNeue.txt", "OFL-DMSans.txt"]) {
      expect(existsSync(join(FONTS_DIR, licence)), licence).toBe(true);
      expect(readFileSync(join(FONTS_DIR, licence), "utf8")).toContain(
        "SIL OPEN FONT LICENSE Version 1.1",
      );
    }
  });

  it("swaps every face and preloads only the latin files the hero paints with", () => {
    const index = readFileSync(join(FONTS_DIR, "index.ts"), "utf8");
    const calls = index.split("localFont({").slice(1);
    expect(calls).toHaveLength(4);
    for (const call of calls) {
      // Text shows at once in the fallback font, never hidden while a file downloads.
      expect(call).toContain('display: "swap"');
      const latinExt = call.includes("latin-ext");
      // latin (h1 in Bebas Neue, body in DM Sans) is preloaded; latin-ext only on demand.
      expect(call.includes("preload: false"), call.slice(0, 80)).toBe(latinExt);
    }
  });

  it("keeps the CSS variable names the rest of the app uses", () => {
    const index = readFileSync(join(FONTS_DIR, "index.ts"), "utf8");
    expect(index).toContain('variable: "--font-display"');
    expect(index).toContain('variable: "--font-body"');
    expect(index).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
  });
});
