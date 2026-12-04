import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { mapsEmbedUrlFromAddress } from "@/lib/maps";

vi.mock("@/components/lazy-map", () => ({
  LazyMap: (props: { embedUrl: string; title: string }) => (
    <div data-testid="lazy-map" data-embed={props.embedUrl} data-title={props.title} />
  ),
}));

import { PublicContactMap } from "@/components/public-contact-map";

function attr(url: string) {
  return url.replaceAll("&", "&amp;");
}

/** /contactos uses the same PublicContactMap + LazyMap privacy gate as the home section. */
describe("/contactos map", () => {
  const contactosLabels = {
    title: "Localização",
    privacyHint: "O mapa só carrega quando pedires — protege a tua privacidade.",
    loadLabel: "Carregar mapa",
    openMapExternalLabel: "Abrir no Google Maps",
    externalMapLabel: "Ver no mapa",
  };

  it("validates CMS embed and uses LazyMap (not a raw iframe)", () => {
    const cms = "https://www.google.com/maps/embed?pb=!1m18";
    const html = renderToStaticMarkup(
      <PublicContactMap {...contactosLabels} mapEmbedUrl={cms} address="Rua A" />,
    );
    expect(html).toContain('data-testid="lazy-map"');
    expect(html).toContain(`data-embed="${cms}"`);
    expect(html).not.toContain("<iframe");
  });

  it("falls back to address-derived embed when mapEmbedUrl is null", () => {
    const html = renderToStaticMarkup(
      <PublicContactMap {...contactosLabels} mapEmbedUrl={null} address="Rua do Ginásio" />,
    );
    expect(html).toContain(`data-embed="${attr(mapsEmbedUrlFromAddress("Rua do Ginásio"))}"`);
  });

  it("rejects hostile mapEmbedUrl and still derives from address", () => {
    const html = renderToStaticMarkup(
      <PublicContactMap
        {...contactosLabels}
        mapEmbedUrl="javascript:alert(1)"
        address="Rua A"
      />,
    );
    expect(html).toContain(`data-embed="${attr(mapsEmbedUrlFromAddress("Rua A"))}"`);
  });
});
