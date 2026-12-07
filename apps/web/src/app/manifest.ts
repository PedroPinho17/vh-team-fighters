import type { MetadataRoute } from "next";

/** Site ink palette — keep in sync with globals.css `--ink`. */
export const PWA_THEME_COLOR = "#0d0f12";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "VH Team Fighters",
    short_name: "VH Team",
    description:
      "Kickboxing: treinos, horários, eventos e contactos da VH Team Fighters. Instala a app para acesso rápido.",
    lang: "pt-PT",
    dir: "ltr",
    id: "/",
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: PWA_THEME_COLOR,
    theme_color: PWA_THEME_COLOR,
    categories: ["sports", "fitness"],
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
        name: "Horários",
        short_name: "Horários",
        url: "/horarios",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Contactos",
        short_name: "Contactos",
        url: "/contactos",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
    ],
  };
}
