import { describe, expect, it } from "vitest";
import { classifySwRequest } from "./sw-routes";

const origin = "https://vh.example";

describe("SW route classification", () => {
  it.each([
    ["/admin", "navigate", "network-only-nav"],
    ["/admin/atletas", "navigate", "network-only-nav"],
    ["/api/public/plans", "navigate", "network-only-nav"],
    ["/api/admin/members", "cors", "bypass"],
    ["/entrar", "navigate", "network-only-nav"],
    ["/registo", "navigate", "network-only-nav"],
    ["/api/auth/get-session", "cors", "bypass"],
    ["/media/members/ana.jpg", "no-cors", "bypass"],
    ["/media/gallery/x.webp", "navigate", "network-only-nav"],
  ] as const)("%s (%s) → %s", (pathname, mode, strategy) => {
    expect(
      classifySwRequest({
        method: "GET",
        url: `${origin}${pathname}`,
        origin,
        mode,
      }),
    ).toBe(strategy);
  });

  it("uses network-first for public navigations", () => {
    expect(
      classifySwRequest({
        method: "GET",
        url: `${origin}/horarios`,
        origin,
        mode: "navigate",
      }),
    ).toBe("network-first-nav");
  });

  it("cache-first for hashed /_next/static assets", () => {
    expect(
      classifySwRequest({
        method: "GET",
        url: `${origin}/_next/static/chunks/app.js`,
        origin,
      }),
    ).toBe("cache-first");
  });

  it("cache-first for app icons and fonts; stale-while-revalidate for other images", () => {
    const at = (p: string) => classifySwRequest({ method: "GET", url: `${origin}${p}`, origin });
    expect(at("/icons/icon-192.png")).toBe("cache-first");
    expect(at("/fonts/display.woff2")).toBe("cache-first");
    expect(at("/_next/static/media/font.ttf")).toBe("cache-first");
    expect(at("/logo.png")).toBe("stale-while-revalidate");
  });

  it("never lets /media (athlete photos, uploads) reach a cache", () => {
    for (const p of ["/media/members/ana.jpg", "/media/avatars/x.png", "/media"]) {
      expect(classifySwRequest({ method: "GET", url: `${origin}${p}`, origin })).toBe("bypass");
    }
  });

  it("bypasses cross-origin, non-GET and unrelated paths", () => {
    expect(
      classifySwRequest({
        method: "POST",
        url: `${origin}/contactos`,
        origin,
        mode: "navigate",
      }),
    ).toBe("bypass");
    expect(
      classifySwRequest({
        method: "GET",
        url: "https://cdn.example/_next/static/a.js",
        origin,
      }),
    ).toBe("bypass");
    expect(
      classifySwRequest({
        method: "GET",
        url: `${origin}/admin/manifest.webmanifest`,
        origin,
      }),
    ).toBe("bypass");
  });
});
