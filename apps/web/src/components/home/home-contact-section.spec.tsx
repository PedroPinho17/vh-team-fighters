import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { mapsEmbedUrlFromAddress } from "@/lib/maps";

vi.mock("@/components/lazy-map", () => ({
  LazyMap: (props: { embedUrl: string }) => (
    <div data-testid="lazy-map" data-embed={props.embedUrl} />
  ),
}));

import { HomeContactSection } from "./home-contact-section";

function render(contact: Parameters<typeof HomeContactSection>[0]["contact"], address: string | null) {
  return renderToStaticMarkup(
    <HomeContactSection locale="pt" contact={contact} address={address} phone={null} email={null} />,
  );
}

function attr(url: string) {
  return url.replaceAll("&", "&amp;");
}

describe("HomeContactSection map states", () => {
  it("uses CMS embed when valid", () => {
    const cms = "https://www.google.com/maps/embed?pb=!1m18";
    const html = render({ mapEmbedUrl: cms }, "Rua A");
    expect(html).toContain(`data-embed="${cms}"`);
  });

  it("derives embed from address when CMS embed is missing", () => {
    const html = render({ mapEmbedUrl: null }, "Rua A, Lobão");
    expect(html).toContain(`data-embed="${attr(mapsEmbedUrlFromAddress("Rua A, Lobão"))}"`);
  });

  it("renders nothing in the map column without embed or address", () => {
    const html = render(null, null);
    expect(html).not.toContain('data-testid="lazy-map"');
    expect(html).not.toContain("Ver no mapa");
  });

  it("hides the Google map column when hideMap is set (FAQ layout owns Leaflet)", () => {
    const html = renderToStaticMarkup(
      <HomeContactSection
        locale="pt"
        contact={{ mapEmbedUrl: "https://www.google.com/maps/embed?pb=!1m18" }}
        address="Rua A"
        phone={null}
        email={null}
        embedded
        hideMap
      />,
    );
    expect(html).toContain('data-testid="home-contact-card"');
    expect(html).not.toContain('data-testid="lazy-map"');
  });
});
