import { describe, expect, it } from "vitest";
import {
  CARTO_DARK_TILES,
  extractGoogleMapsEmbedSrc,
  isGoogleMapsEmbedUrl,
  isStoredGoogleMapsEmbedUrl,
  mapsDirectionsUrl,
  mapsEmbedUrlFromAddress,
  mapsSearchUrl,
  resolveMapEmbedUrl,
} from "./maps";

describe("isGoogleMapsEmbedUrl", () => {
  it("accepts classic /maps/embed URLs", () => {
    expect(isGoogleMapsEmbedUrl("https://www.google.com/maps/embed?pb=!1m18")).toBe(true);
    expect(
      isGoogleMapsEmbedUrl("  https://www.google.com/maps/embed/v1/place?key=k&q=Lob%C3%A3o "),
    ).toBe(true);
  });

  it("accepts address-derived /maps?q=…&output=embed", () => {
    expect(
      isGoogleMapsEmbedUrl("https://www.google.com/maps?q=Rua%20A&output=embed"),
    ).toBe(true);
    expect(isGoogleMapsEmbedUrl(mapsEmbedUrlFromAddress("Rua A, Lobão"))).toBe(true);
  });

  it("rejects everything else", () => {
    for (const bad of [
      null,
      undefined,
      "",
      "http://www.google.com/maps/embed?pb=1",
      "https://www.google.com/maps?q=x",
      "https://maps.google.com/maps/embed",
      "https://www.google.com.evil.example/maps/embed",
      "https://www.google.com@evil.example/maps/embed",
      "https://evil.example/?u=https://www.google.com/maps/embed",
      "javascript:alert(1)",
      "//www.google.com/maps/embed",
    ]) {
      expect(isGoogleMapsEmbedUrl(bad)).toBe(false);
    }
  });
});

describe("isStoredGoogleMapsEmbedUrl", () => {
  it("accepts only /maps/embed for CMS storage", () => {
    expect(isStoredGoogleMapsEmbedUrl("https://www.google.com/maps/embed?pb=1")).toBe(true);
    expect(isStoredGoogleMapsEmbedUrl("https://www.google.com/maps?q=x&output=embed")).toBe(false);
  });
});

describe("mapsEmbedUrlFromAddress", () => {
  it("builds the free embed URL", () => {
    expect(mapsEmbedUrlFromAddress("Rua A, 4525 Lobão")).toBe(
      "https://www.google.com/maps?q=Rua%20A%2C%204525%20Lob%C3%A3o&output=embed",
    );
  });
});

describe("mapsSearchUrl", () => {
  it("encodes the address", () => {
    expect(mapsSearchUrl("Rua A, 4525 Lobão")).toBe(
      "https://www.google.com/maps/search/?api=1&query=Rua%20A%2C%204525%20Lob%C3%A3o",
    );
  });
});

describe("mapsDirectionsUrl", () => {
  it("builds Google Maps directions from coordinates", () => {
    expect(mapsDirectionsUrl(40.98, -8.47)).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=40.98,-8.47",
    );
  });
});

describe("CARTO dark tiles", () => {
  it("points at the dark_all basemap", () => {
    expect(CARTO_DARK_TILES).toContain("basemaps.cartocdn.com/dark_all/");
  });
});

describe("extractGoogleMapsEmbedSrc", () => {
  it("returns null for empty input", () => {
    expect(extractGoogleMapsEmbedSrc("")).toBeNull();
    expect(extractGoogleMapsEmbedSrc("   ")).toBeNull();
    expect(extractGoogleMapsEmbedSrc(null)).toBeNull();
  });

  it("accepts a bare embed URL", () => {
    const url = "https://www.google.com/maps/embed?pb=!1m18";
    expect(extractGoogleMapsEmbedSrc(url)).toBe(url);
  });

  it("extracts src from an iframe tag", () => {
    const src = "https://www.google.com/maps/embed?pb=!1m18&z=15";
    expect(
      extractGoogleMapsEmbedSrc(
        `<iframe src="${src}" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy"></iframe>`,
      ),
    ).toBe(src);
  });

  it("rejects non-embed URLs and hostile hosts", () => {
    expect(extractGoogleMapsEmbedSrc("https://www.google.com/maps?q=x&output=embed")).toBeNull();
    expect(
      extractGoogleMapsEmbedSrc('<iframe src="https://evil.example/maps/embed"></iframe>'),
    ).toBeNull();
    expect(extractGoogleMapsEmbedSrc("javascript:alert(1)")).toBeNull();
  });
});

describe("resolveMapEmbedUrl", () => {
  it("prefers a valid CMS embed over the address", () => {
    const cms = "https://www.google.com/maps/embed?pb=!1m18";
    expect(resolveMapEmbedUrl(cms, "Rua A")).toBe(cms);
  });

  it("falls back to an address-derived embed", () => {
    expect(resolveMapEmbedUrl(null, "Rua A")).toBe(mapsEmbedUrlFromAddress("Rua A"));
    expect(resolveMapEmbedUrl("https://evil.example/x", "Rua A")).toBe(
      mapsEmbedUrlFromAddress("Rua A"),
    );
  });

  it("returns null when neither is usable", () => {
    expect(resolveMapEmbedUrl(null, null)).toBeNull();
    expect(resolveMapEmbedUrl("https://evil.example/x", "  ")).toBeNull();
  });
});
