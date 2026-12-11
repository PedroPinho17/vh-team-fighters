/** @vitest-environment jsdom */

import { describe, expect, it } from "vitest";
import {
  DARK_TILE_FILTER,
  DARK_TILE_PANE_CLASS,
  OSM_ATTRIBUTION,
  OSM_TILE_URL,
  clubPinIconHtml,
  DEFAULT_PIN_LOGO,
  extractGoogleMapsEmbedSrc,
  isGoogleMapsEmbedUrl,
  isStoredGoogleMapsEmbedUrl,
  LOBAO_GYM_COORDINATES,
  mapsDirectionsUrl,
  mapsEmbedUrlFromAddress,
  mapsSearchUrl,
  parseCoordinatesFromMapEmbedUrl,
  resolveGymMapCoordinates,
  resolveMapEmbedUrl,
  safeExternalHttpUrl,
  safePinLogoUrl,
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

describe("safePinLogoUrl", () => {
  it("keeps same-origin paths and http(s) URLs", () => {
    expect(safePinLogoUrl("/logo.png")).toBe("/logo.png");
    expect(safePinLogoUrl(" https://cdn.example/crest.png ")).toBe("https://cdn.example/crest.png");
    expect(safePinLogoUrl("http://127.0.0.1:3902/vh-media/crest.png")).toBe(
      "http://127.0.0.1:3902/vh-media/crest.png",
    );
  });

  it("falls back to the default crest for anything else", () => {
    for (const bad of [
      null,
      undefined,
      "",
      "  ",
      "javascript:alert(1)",
      "data:image/svg+xml,<svg onload=alert(1)>",
      "//evil.example/x.png",
      "/\\evil.example/x.png",
      "not a url",
    ]) {
      expect(safePinLogoUrl(bad)).toBe(DEFAULT_PIN_LOGO);
    }
  });
});

describe("clubPinIconHtml", () => {
  it("cannot break out of the img src attribute", () => {
    const html = clubPinIconHtml('/x.png" onerror="alert(1)"><script>alert(2)</script>');
    expect(html).not.toContain('" onerror=');
    expect(html).not.toContain("<script>");
    expect(html).toContain('src="/x.png&quot; onerror=&quot;alert(1)&quot;&gt;&lt;script&gt;');

    const doc = new DOMParser().parseFromString(html, "text/html");
    const imgs = doc.querySelectorAll("img");
    expect(imgs).toHaveLength(1);
    expect(imgs[0].getAttribute("onerror")).toBeNull();
    expect(doc.querySelector("script")).toBeNull();
  });

  it("renders a safe logo URL and the default crest for unsafe ones", () => {
    expect(clubPinIconHtml("https://cdn.example/crest.png")).toContain(
      'src="https://cdn.example/crest.png"',
    );
    expect(clubPinIconHtml("javascript:alert(1)")).toContain(`src="${DEFAULT_PIN_LOGO}"`);
  });
});

describe("OpenStreetMap dark tiles", () => {
  it("uses the free OSM tile server with no API key or CARTO host", () => {
    expect(OSM_TILE_URL).toBe("https://tile.openstreetmap.org/{z}/{x}/{y}.png");
    expect(OSM_TILE_URL).not.toMatch(/cartocdn|api_?key|access_token/i);
  });

  it("credits OpenStreetMap contributors with a link to the copyright page", () => {
    expect(OSM_ATTRIBUTION).toContain("OpenStreetMap</a> contributors");
    expect(OSM_ATTRIBUTION).toContain("https://www.openstreetmap.org/copyright");
  });

  it("darkens only the tile pane, with the same filter as the documented constant", () => {
    expect(DARK_TILE_PANE_CLASS).toContain("[&_.leaflet-tile-pane]:[filter:");
    expect(DARK_TILE_PANE_CLASS).toContain(DARK_TILE_FILTER.replaceAll(" ", "_"));
    expect(DARK_TILE_PANE_CLASS).not.toMatch(/leaflet-(marker|control|popup)/);
  });
});

describe("clubPinIconHtml round logo", () => {
  it("clips the inner logo to a circle so square logos show no corners", () => {
    const html = clubPinIconHtml("/logo.png");
    expect(html).toMatch(/<img[^>]*border-radius:9999px/);
    expect(html).toMatch(/<img[^>]*object-fit:cover/);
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

describe("resolveGymMapCoordinates", () => {
  it("prefers explicit contact latitude/longitude", () => {
    expect(
      resolveGymMapCoordinates({
        latitude: 41.1,
        longitude: -8.6,
        mapEmbedUrl: "https://www.google.com/maps/embed?pb=!3d40.9!2d-8.4",
        address: "Lobão",
      }),
    ).toEqual({ lat: 41.1, lng: -8.6 });
  });

  it("parses coordinates from a Google embed pb string", () => {
    expect(
      parseCoordinatesFromMapEmbedUrl(
        "https://www.google.com/maps/embed?pb=!1m18!3d40.9927!2d-8.4879",
      ),
    ).toEqual({ lat: 40.9927, lng: -8.4879 });
  });

  it("falls back to Lobão when only the club address is set", () => {
    expect(
      resolveGymMapCoordinates({
        latitude: null,
        longitude: null,
        mapEmbedUrl: null,
        address: "R. Principal n.º 104, Lobão",
      }),
    ).toEqual(LOBAO_GYM_COORDINATES);
  });

  it("returns null without address or coordinates", () => {
    expect(resolveGymMapCoordinates({})).toBeNull();
  });
});

describe("safeExternalHttpUrl", () => {
  it("keeps absolute http(s) URLs", () => {
    expect(safeExternalHttpUrl(" https://www.google.com/maps/dir/?api=1&destination=1,2 ")).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=1,2",
    );
  });

  it.each(["javascript:alert(1)", "data:text/html,x", "/relative", "//evil.example", "", null])(
    "rejects %j",
    (raw) => {
      expect(safeExternalHttpUrl(raw)).toBeNull();
    },
  );
});
