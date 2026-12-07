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

  it("stale-while-revalidate for same-origin images and fonts", () => {
    expect(
      classifySwRequest({
        method: "GET",
        url: `${origin}/icons/icon-192.png`,
        origin,
      }),
    ).toBe("stale-while-revalidate");
    expect(
      classifySwRequest({
        method: "GET",
        url: `${origin}/fonts/display.woff2`,
        origin,
      }),
    ).toBe("stale-while-revalidate");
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
        url: `${origin}/manifest.webmanifest`,
        origin,
      }),
    ).toBe("bypass");
  });
});
