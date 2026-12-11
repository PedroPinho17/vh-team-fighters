import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const publicGet = vi.hoisted(() => vi.fn());
const getPublicModules = vi.hoisted(() => vi.fn());
const getSiteContent = vi.hoisted(() => vi.fn());
const getRequestLocale = vi.hoisted(() => vi.fn(async () => "pt" as const));
const getBranding = vi.hoisted(() => vi.fn());

vi.mock("@/lib/api", () => ({ publicGet }));
vi.mock("@/lib/modules", () => ({ getPublicModules }));
vi.mock("@/lib/site-content", async () => {
  const actual = await vi.importActual<typeof import("@/lib/site-content")>("@/lib/site-content");
  return { ...actual, getSiteContent };
});
vi.mock("@/lib/locale-server", () => ({ getRequestLocale }));
vi.mock("@/lib/branding", () => ({ getBranding }));
vi.mock("@/components/enrollment-form", () => ({
  EnrollmentForm: () => <div data-testid="enrollment-form" />,
}));
vi.mock("@/components/enrollments-closed", () => ({
  EnrollmentsClosed: () => <div data-testid="enrollments-closed" />,
}));
vi.mock("@/components/club-map", () => ({
  ClubMap: (props: {
    lat?: number | null;
    lng?: number | null;
    title?: string;
    logoUrl?: string | null;
  }) => (
    <div
      data-testid="club-map"
      data-lat={props.lat ?? ""}
      data-lng={props.lng ?? ""}
      data-title={props.title ?? ""}
      data-logo-url={props.logoUrl ?? ""}
    />
  ),
}));

describe("/contactos map + association card", () => {
  beforeEach(() => {
    getRequestLocale.mockResolvedValue("pt");
    getPublicModules.mockResolvedValue({ enrollments: true });
    getBranding.mockResolvedValue({ logoUrl: "/logo.png" });
    publicGet.mockResolvedValue({
      address: "R. Principal n.º 104, Lobão",
      latitude: 40.9927,
      longitude: -8.4879,
      phone: "917 673 853",
      email: "clube@vhteamfighters.pt",
      openingHours: [],
    });
    getSiteContent.mockResolvedValue({
      settings: {
        id: "s1",
        clubName: "VH Team Fighters",
        navigationLinks: [],
        associationAddress: "Rua São Roque 214",
        associationInstagram: "@associacao_vh",
      },
      pages: {},
      modalities: [],
      faq: [],
    });
  });

  it("renders the dark ClubMap and places ASSOCIAÇÃO under the form column", async () => {
    const { default: Page } = await import("./page");
    const ui = await Page();
    const html = renderToStaticMarkup(ui);

    expect(html).toContain('data-testid="contactos-gym-map"');
    expect(html).toContain('data-testid="club-map"');
    expect(html).toContain('data-lat="40.9927"');
    expect(html).not.toContain('data-testid="lazy-map"');

    const formIdx = html.indexOf('data-testid="enrollment-form"');
    const assocIdx = html.indexOf('data-testid="contactos-association-card"');
    const mapIdx = html.indexOf('data-testid="contactos-gym-map"');
    expect(formIdx).toBeGreaterThan(-1);
    expect(assocIdx).toBeGreaterThan(formIdx);
    expect(mapIdx).toBeGreaterThan(-1);
  });

  it("map pin uses the club logo from the backoffice", async () => {
    getBranding.mockResolvedValue({ logoUrl: "https://cdn.example/branding/crest.png?v=2" });
    const { default: Page } = await import("./page");
    const html = renderToStaticMarkup(await Page());
    expect(html).toContain('data-logo-url="https://cdn.example/branding/crest.png?v=2"');
  });

  it("map pin falls back to /logo.png when branding is unavailable", async () => {
    getBranding.mockRejectedValue(new Error("API down"));
    const { default: Page } = await import("./page");
    const html = renderToStaticMarkup(await Page());
    expect(html).toContain('data-logo-url="/logo.png"');
  });
});
