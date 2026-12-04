import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { resolveMapEmbedUrlMock } = vi.hoisted(() => ({
  resolveMapEmbedUrlMock: vi.fn(),
}));

vi.mock("@/components/lazy-map", () => ({
  LazyMap: (props: { embedUrl: string; title: string }) => (
    <div data-testid="lazy-map" data-embed={props.embedUrl} data-title={props.title} />
  ),
}));

vi.mock("@/lib/maps", async () => {
  const actual = await vi.importActual<typeof import("@/lib/maps")>("@/lib/maps");
  resolveMapEmbedUrlMock.mockImplementation(actual.resolveMapEmbedUrl);
  return {
    ...actual,
    resolveMapEmbedUrl: resolveMapEmbedUrlMock,
  };
});

import { mapsEmbedUrlFromAddress, mapsSearchUrl, resolveMapEmbedUrl } from "@/lib/maps";
import { PublicContactMap } from "./public-contact-map";

const labels = {
  title: "Mapa",
  privacyHint: "privacy",
  loadLabel: "Carregar mapa",
  openMapExternalLabel: "Abrir no Google Maps",
  externalMapLabel: "Ver no mapa",
};

function attr(url: string) {
  return url.replaceAll("&", "&amp;");
}

describe("PublicContactMap (/contactos + home)", () => {
  beforeEach(async () => {
    const actual = await vi.importActual<typeof import("@/lib/maps")>("@/lib/maps");
    resolveMapEmbedUrlMock.mockReset();
    resolveMapEmbedUrlMock.mockImplementation(actual.resolveMapEmbedUrl);
  });

  it("state 1: valid CMS embed → LazyMap with that URL", () => {
    const cms = "https://www.google.com/maps/embed?pb=!1m18";
    const html = renderToStaticMarkup(
      <PublicContactMap {...labels} mapEmbedUrl={cms} address="Rua A" />,
    );
    expect(html).toContain('data-testid="lazy-map"');
    expect(html).toContain(`data-embed="${cms}"`);
    expect(html).not.toContain("Ver no mapa");
  });

  it("state 2: no CMS embed → LazyMap with address-derived URL", () => {
    const html = renderToStaticMarkup(
      <PublicContactMap {...labels} mapEmbedUrl={null} address="Rua A, Lobão" />,
    );
    expect(html).toContain(`data-embed="${attr(mapsEmbedUrlFromAddress("Rua A, Lobão"))}"`);
  });

  it("state 3: resolve fails with address → external-link fallback", () => {
    resolveMapEmbedUrlMock.mockReturnValueOnce(null);
    const html = renderToStaticMarkup(
      <PublicContactMap {...labels} mapEmbedUrl={null} address="Rua A" />,
    );
    expect(html).toContain("Ver no mapa");
    expect(html).toContain(attr(mapsSearchUrl("Rua A")));
    expect(html).not.toContain('data-testid="lazy-map"');
    expect(resolveMapEmbedUrl).toBe(resolveMapEmbedUrlMock);
  });

  it("returns nothing without embed or address", () => {
    expect(
      renderToStaticMarkup(<PublicContactMap {...labels} mapEmbedUrl={null} address={null} />),
    ).toBe("");
  });
});
