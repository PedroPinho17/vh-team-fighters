/** Shared by the CLI script and its Vitest suite. */

const PRELOADED_WOFF2 = /\.p\.woff2$/;

/**
 * @param {unknown} manifest
 * @returns {{ preloadedWoff2: string[] }}
 */
export function assertNextFontManifest(manifest) {
  if (!manifest || typeof manifest !== "object") {
    throw new Error("next-font-manifest: expected a JSON object");
  }
  const app = /** @type {{ app?: Record<string, unknown> }} */ (manifest).app;
  if (!app || typeof app !== "object") {
    throw new Error('next-font-manifest: missing "app" map (Windows builds may leave it empty — run this check on Linux CI)');
  }

  const preloadedWoff2 = [];
  for (const files of Object.values(app)) {
    if (!Array.isArray(files)) continue;
    for (const file of files) {
      if (typeof file === "string" && PRELOADED_WOFF2.test(file)) {
        preloadedWoff2.push(file);
      }
    }
  }

  if (preloadedWoff2.length < 2) {
    throw new Error(
      `next-font-manifest: expected ≥2 preloaded .p.woff2 under app, found ${preloadedWoff2.length}`,
    );
  }
  return { preloadedWoff2 };
}
