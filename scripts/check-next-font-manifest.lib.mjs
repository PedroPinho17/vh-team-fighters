/** Shared by the CLI script and its Vitest suite. */

import { existsSync } from "node:fs";
import { join } from "node:path";

const PRELOADED_WOFF2 = /\.p\.woff2$/;

/**
 * @param {unknown} manifest
 * @param {string} [nextDir] Absolute path to the Next build root (parent of `server/`).
 * @returns {{ preloadedWoff2: string[] }}
 */
export function assertNextFontManifest(manifest, nextDir) {
  if (!manifest || typeof manifest !== "object") {
    throw new Error("next-font-manifest: expected a JSON object");
  }
  const app = /** @type {{ app?: Record<string, unknown> }} */ (manifest).app;
  if (!app || typeof app !== "object") {
    throw new Error(
      'next-font-manifest: missing "app" map (Windows builds may leave it empty — run this check on Linux CI)',
    );
  }

  const unique = new Set();
  for (const files of Object.values(app)) {
    if (!Array.isArray(files)) continue;
    for (const file of files) {
      if (typeof file === "string" && PRELOADED_WOFF2.test(file)) {
        unique.add(file);
      }
    }
  }

  const preloadedWoff2 = [...unique];
  if (preloadedWoff2.length < 2) {
    throw new Error(
      `next-font-manifest: expected ≥2 unique preloaded .p.woff2 under app, found ${preloadedWoff2.length}`,
    );
  }

  if (nextDir) {
    const missing = preloadedWoff2.filter((file) => !existsSync(join(nextDir, file)));
    if (missing.length > 0) {
      throw new Error(
        `next-font-manifest: missing font file(s) on disk under ${nextDir}: ${missing.join(", ")}`,
      );
    }
  }

  return { preloadedWoff2 };
}
