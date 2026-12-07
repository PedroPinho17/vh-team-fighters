#!/usr/bin/env node
/**
 * Fails unless apps/web/.next/server/next-font-manifest.json lists at least two
 * unique preloaded .woff2 files under "app", and those files exist on disk.
 * Next 15 emits preloaded fonts as *.p.woff2 (see next-font-manifest-plugin).
 *
 * Usage: node scripts/check-next-font-manifest.mjs [path-to-manifest.json]
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { assertNextFontManifest } from "./check-next-font-manifest.lib.mjs";

const manifestPath = resolve(
  process.argv[2] ?? "apps/web/.next/server/next-font-manifest.json",
);
const nextDir = dirname(dirname(manifestPath));

try {
  const raw = readFileSync(manifestPath, "utf8");
  const manifest = JSON.parse(raw);
  const result = assertNextFontManifest(manifest, nextDir);
  console.log(
    `next-font-manifest OK: ${result.preloadedWoff2.length} unique preloaded .woff2 under app`,
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
