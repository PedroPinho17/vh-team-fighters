import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/** apps/web/src/fonts, resolved from this file (not from process.cwd()). */
const FONTS_DIR = dirname(fileURLToPath(import.meta.url));
const SRC_DIR = join(FONTS_DIR, "..");
const SELF = fileURLToPath(import.meta.url);

/** import … from "next/font/google", import("next/font/google"), require("next/font/google"). */
const GOOGLE_FONT_IMPORT =
  /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)["']next\/font\/google["']/;

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) sourceFiles(full, out);
    else if (/\.(c|m)?(t|j)sx?$/.test(name) && full !== SELF) out.push(full);
  }
  return out;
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

  it("keeps the CSS variable names the rest of the app uses", () => {
    const index = readFileSync(join(FONTS_DIR, "index.ts"), "utf8");
    expect(index).toContain('variable: "--font-display"');
    expect(index).toContain('variable: "--font-body"');
    expect(index).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
  });
});
