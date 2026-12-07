import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const home = vi.hoisted(() => ({ value: null as Record<string, unknown> | null, fail: false }));

vi.mock("@/lib/api", () => ({
  publicGet: async () => {
    if (home.fail) throw new Error("API down");
    return home.value;
  },
}));

import {
  faviconMetadata,
  getBranding,
  iconTypeFromUrl,
  STATIC_APPLE_TOUCH_ICON,
  STATIC_FAVICON,
} from "./branding";

describe("favicon metadata", () => {
  const previous = process.env.NEXT_PUBLIC_S3_PUBLIC_URL;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_S3_PUBLIC_URL = "https://media.example.org";
    home.fail = false;
  });

  afterEach(() => {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_S3_PUBLIC_URL;
    else process.env.NEXT_PUBLIC_S3_PUBLIC_URL = previous;
  });

  it("uses the static 192px icon when no CMS favicon was uploaded (even with a CMS logo)", async () => {
    home.value = { logoKey: "branding/logo.png", faviconKey: null, updatedAt: "2026-03-04T12:00:00.000Z" };
    const branding = await getBranding();
    expect(branding.hasCmsFavicon).toBe(false);
    expect(branding.logoUrl).toMatch(/branding\/logo\.png\?v=/);
    expect(faviconMetadata(branding)).toEqual({
      icon: [STATIC_FAVICON],
      shortcut: "/icons/icon-192.png",
      apple: [STATIC_APPLE_TOUCH_ICON],
    });
  });

  it("falls back to static icons when the API is unreachable", async () => {
    home.fail = true;
    const branding = await getBranding();
    expect(branding.logoUrl).toBe("/logo.png");
    expect(faviconMetadata(branding).icon).toEqual([STATIC_FAVICON]);
  });

  it("emits only the CMS favicon (no static icon-192) and keeps the static apple icon", async () => {
    home.value = { faviconKey: "branding/fav.png", updatedAt: "2026-03-04T12:00:00.000Z" };
    const branding = await getBranding();
    const v = Date.parse("2026-03-04T12:00:00.000Z");
    const cms = `https://media.example.org/branding/fav.png?v=${v}`;
    const icons = faviconMetadata(branding);
    expect(icons).toEqual({
      icon: [{ url: cms, type: "image/png" }],
      shortcut: cms,
      apple: [STATIC_APPLE_TOUCH_ICON],
    });
    expect(icons.icon.map((i) => i.url)).not.toContain("/icons/icon-192.png");
    expect(icons.apple).toEqual([STATIC_APPLE_TOUCH_ICON]);
  });

  it.each([
    ["branding/fav.png?v=1", "image/png"],
    ["branding/fav.JPG", "image/jpeg"],
    ["branding/fav.jpeg?v=2", "image/jpeg"],
    ["branding/fav.svg", "image/svg+xml"],
    ["branding/favicon.ico#x", "image/x-icon"],
    ["branding/fav", undefined],
  ])("icon type for %s is %s", (url, type) => {
    expect(iconTypeFromUrl(url)).toBe(type);
  });

  it("omits the type for an unknown extension and still excludes the static fallback", () => {
    const icons = faviconMetadata({ hasCmsFavicon: true, cmsFaviconUrl: "https://cdn/x/fav" });
    expect(icons.icon).toEqual([{ url: "https://cdn/x/fav" }]);
    expect(icons.icon.map((i) => i.url)).not.toContain(STATIC_FAVICON.url);
  });
});
