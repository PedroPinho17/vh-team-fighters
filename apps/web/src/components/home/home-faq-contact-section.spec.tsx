import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/club-map", () => ({
  ClubMap: (props: {
    logoUrl?: string | null;
    lat?: number | null;
    lng?: number | null;
    latitude?: number | null;
    longitude?: number | null;
  }) => (
    <div
      data-testid="club-map-mock"
      data-logo={props.logoUrl ?? ""}
      data-lat={String(props.lat ?? props.latitude ?? "")}
      data-lng={String(props.lng ?? props.longitude ?? "")}
    />
  ),
}));

vi.mock("@/components/faq-accordion", () => ({
  FaqAccordion: () => <div data-testid="faq-accordion" />,
}));

import { HomeFaqContactSection } from "./home-faq-contact-section";

describe("HomeFaqContactSection", () => {
  it("places the map under the FAQ and hides the Google map under contacts", () => {
    const html = renderToStaticMarkup(
      <HomeFaqContactSection
        locale="pt"
        faq={[{ id: "1", question: "Q?", answer: "A", order: 0, published: true }]}
        showFaq
        showContact
        contact={{ latitude: 41, longitude: -8.5, phone: "917" }}
        address="R. Principal n.º 104"
        phone="917"
        email={null}
        clubName="VH Team Fighters"
        logoUrl="https://cdn.example/logo.png"
      />,
    );
    expect(html).toContain('data-testid="home-faq-contact"');
    expect(html).toContain('data-testid="club-map-mock"');
    expect(html).toContain('data-logo="https://cdn.example/logo.png"');
    expect(html).toContain('data-lat="41"');
    expect(html).toContain('data-testid="home-contact-card"');
    expect(html).not.toContain('data-testid="lazy-map"');
    // FAQ heading appears before the map mock in the left column markup.
    const faqIdx = html.indexOf("Perguntas frequentes");
    const mapIdx = html.indexOf('data-testid="club-map-mock"');
    expect(faqIdx).toBeGreaterThan(-1);
    expect(mapIdx).toBeGreaterThan(faqIdx);
  });

  it("falls back to Lobão coordinates when only the gym address is set", () => {
    const html = renderToStaticMarkup(
      <HomeFaqContactSection
        locale="pt"
        faq={[]}
        showFaq={false}
        showContact
        contact={{ phone: "917" }}
        address="R. Principal n.º 104, Lobão"
        phone="917"
        email={null}
        clubName="VH Team Fighters"
        logoUrl="/logo.png"
      />,
    );
    expect(html).toContain('data-lat="40.9927"');
    expect(html).toContain('data-lng="-8.4879"');
  });
});
