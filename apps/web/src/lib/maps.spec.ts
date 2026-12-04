import { describe, expect, it } from "vitest";
import { isGoogleMapsEmbedUrl, mapsSearchUrl } from "./maps";

describe("isGoogleMapsEmbedUrl", () => {
  it("accepts Google Maps embed URLs", () => {
    expect(isGoogleMapsEmbedUrl("https://www.google.com/maps/embed?pb=!1m18")).toBe(true);
    expect(isGoogleMapsEmbedUrl("  https://www.google.com/maps/embed/v1/place?key=k&q=Lob%C3%A3o ")).toBe(true);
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

describe("mapsSearchUrl", () => {
  it("encodes the address", () => {
    expect(mapsSearchUrl("Rua A, 4525 Lobão")).toBe(
      "https://www.google.com/maps/search/?api=1&query=Rua%20A%2C%204525%20Lob%C3%A3o",
    );
  });
});
