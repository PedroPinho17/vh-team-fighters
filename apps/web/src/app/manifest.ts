import type { MetadataRoute } from "next";

/** Site ink palette — keep in sync with globals.css `--ink` (checked in pwa.spec.ts). */
export const PWA_THEME_COLOR = "#0d0f12";

/**
 * Installable app of the club's backoffice: opens on /admin (sign-in when needed).
 * `id` stays "/" so devices that installed the earlier version keep the same app.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "VH Team Fighters",
    short_name: "VHTF",
    description:
      "Gestão da VH Team Fighters: atletas, pagamentos e notificações, com acesso rápido a partir do ecrã principal.",
    lang: "pt-PT",
    dir: "ltr",
    id: "/",
    start_url: "/admin",
    scope: "/",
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
