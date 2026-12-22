import type { MetadataRoute } from "next";
import { DEFAULT_BRAND_CONFIG, getBrandConfig, resolveAppShortName, type BrandConfig } from "@vh/shared";

/** Site ink palette — keep in sync with globals.css `--ink` (checked in pwa.spec.ts). */
export const PWA_THEME_COLOR = "#0d0f12";

/** Served by app/admin/manifest.webmanifest and linked only from the /admin layout. */
export const ADMIN_MANIFEST_PATH = "/admin/manifest.webmanifest";

/**
 * Installable app of the club's backoffice, offered only inside /admin: opens on /admin
 * (sign-in when needed) and its scope is the back office.
 *
 * The scope is "/admin" and not "/admin/": a manifest whose start_url ("/admin") falls outside
 * its scope is invalid, and the browser then drops the scope. "/admin" matches "/admin" and
 * every "/admin/…" page.
 * `id` stays "/" so devices that installed the earlier version keep the same app.
 *
 * Name and description come from the brand (CLUB_NAME at runtime). The theme colour stays the
 * site ink, as in the page viewport, so the default club looks the same.
 */
export function adminManifest(
  appShortName?: string | null,
  brand: BrandConfig = getBrandConfig(),
): MetadataRoute.Manifest {
  return {
    name: brand.clubName,
    short_name: manifestShortName(appShortName, brand),
    description: `Gestão da ${brand.clubName}: atletas, pagamentos e notificações, com acesso rápido a partir do ecrã principal.`,
    lang: "pt-PT",
    dir: "ltr",
    id: "/",
    start_url: "/admin",
    scope: "/admin",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: PWA_THEME_COLOR,
    theme_color: PWA_THEME_COLOR,
    categories: ["sports", "business"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Pagamentos",
        short_name: "Pagamentos",
        url: "/admin/pagamentos",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Atletas",
        short_name: "Atletas",
        url: "/admin/atletas",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
    ],
  };
}

/**
 * Definições › Geral «Nome curto da app» first; then a custom CLUB_SHORT_NAME; then "VHTF".
 * The default short name («VH Team») is not used, so existing installs keep «VHTF».
 */
export function manifestShortName(appShortName: string | null | undefined, brand: BrandConfig): string {
  if (appShortName?.trim() || brand.shortName === DEFAULT_BRAND_CONFIG.shortName) {
    return resolveAppShortName(appShortName);
  }
  return resolveAppShortName(brand.shortName);
}
