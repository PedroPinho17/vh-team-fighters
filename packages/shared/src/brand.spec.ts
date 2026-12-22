import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_BRAND_CONFIG, getBrandConfig, resolveBrandConfig } from "./brand";

describe("resolveBrandConfig", () => {
  it("returns the VH Team Fighters defaults with no variables", () => {
    expect(resolveBrandConfig({})).toEqual(DEFAULT_BRAND_CONFIG);
    expect(resolveBrandConfig({}).clubName).toBe("VH Team Fighters");
    expect(resolveBrandConfig({}).associationName).toBe("Associação VH Team Fighters");
  });

  it("applies every custom override", () => {
    expect(
      resolveBrandConfig({
        CLUB_NAME: "Dragões do Norte",
        CLUB_SHORT_NAME: "Dragões",
        CLUB_ASSOCIATION_NAME: "Clube Desportivo Dragões do Norte",
        CLUB_LOCATION: "Braga",
        CLUB_ACCENT: "#1D4ED8",
        CLUB_ACCENT_STRONG: "#1e3a8a",
        CLUB_EMAIL_FROM_DEFAULT: "noreply@dragoes.local",
        CLUB_SITE_URL_EXAMPLE: "https://dragoes.pt",
      }),
    ).toEqual({
      clubName: "Dragões do Norte",
      shortName: "Dragões",
      associationName: "Clube Desportivo Dragões do Norte",
      location: "Braga",
      accent: "#1D4ED8",
      accentStrong: "#1e3a8a",
      emailFromDefault: "noreply@dragoes.local",
      siteUrlExample: "https://dragoes.pt",
    });
  });

  it("trims values and treats blank strings as unset", () => {
    const brand = resolveBrandConfig({
      CLUB_NAME: "  Dragões  ",
      CLUB_SHORT_NAME: "   ",
      CLUB_LOCATION: "",
      CLUB_ACCENT: " #00ff00 ",
    });
    expect(brand.clubName).toBe("Dragões");
    expect(brand.shortName).toBe(DEFAULT_BRAND_CONFIG.shortName);
    expect(brand.location).toBe(DEFAULT_BRAND_CONFIG.location);
    expect(brand.accent).toBe("#00ff00");
  });

  it("derives the association name from a custom club name", () => {
    expect(resolveBrandConfig({ CLUB_NAME: "Dragões" }).associationName).toBe("Associação Dragões");
    expect(resolveBrandConfig({ CLUB_NAME: "VH Team Fighters" }).associationName).toBe(
      DEFAULT_BRAND_CONFIG.associationName,
    );
  });

  it.each(["red", "#fff", "#12345g", "#1234567", "#dc2626;}body{x", "url(x)"])(
    "falls back on the invalid colour %s",
    (value) => {
      const brand = resolveBrandConfig({ CLUB_ACCENT: value, CLUB_ACCENT_STRONG: value });
      expect(brand.accent).toBe(DEFAULT_BRAND_CONFIG.accent);
      expect(brand.accentStrong).toBe(DEFAULT_BRAND_CONFIG.accentStrong);
    },
  );

  it("strips trailing slashes and accepts http", () => {
    expect(resolveBrandConfig({ CLUB_SITE_URL_EXAMPLE: "https://clube.pt///" }).siteUrlExample).toBe(
      "https://clube.pt",
    );
    expect(resolveBrandConfig({ CLUB_SITE_URL_EXAMPLE: "http://localhost:3000/" }).siteUrlExample).toBe(
      "http://localhost:3000",
    );
  });

  it.each(["clube.pt", "ftp://clube.pt", "javascript:alert(1)", "https://", "https:// clube.pt"])(
    "falls back on the invalid URL %s",
    (value) => {
      expect(resolveBrandConfig({ CLUB_SITE_URL_EXAMPLE: value }).siteUrlExample).toBe(
        DEFAULT_BRAND_CONFIG.siteUrlExample,
      );
    },
  );
});

describe("getBrandConfig", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("reads process.env at call time", () => {
    vi.stubEnv("CLUB_NAME", "");
    expect(getBrandConfig().clubName).toBe("VH Team Fighters");
    vi.stubEnv("CLUB_NAME", "Dragões");
    expect(getBrandConfig().clubName).toBe("Dragões");
    expect(resolveBrandConfig().clubName).toBe("Dragões");
  });
});
