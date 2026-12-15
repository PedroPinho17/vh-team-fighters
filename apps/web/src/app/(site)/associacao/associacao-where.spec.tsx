/** @vitest-environment jsdom */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getPublicModules = vi.hoisted(() => vi.fn());
const getPublicAssociacao = vi.hoisted(() => vi.fn());
const getSiteContent = vi.hoisted(() => vi.fn());
const getRequestLocale = vi.hoisted(() => vi.fn(async () => "pt" as const));
const publicGet = vi.hoisted(() => vi.fn());

vi.mock("@/lib/modules", () => ({ getPublicModules }));
vi.mock("@/lib/site-content", async () => {
  const actual = await vi.importActual<typeof import("@/lib/site-content")>("@/lib/site-content");
  return {
    ...actual,
    getPublicAssociacao,
    getSiteContent,
  };
});
vi.mock("@/lib/locale-server", () => ({ getRequestLocale }));
vi.mock("@/lib/api", () => ({ publicGet }));
vi.mock("@/components/club-map", () => ({
  ClubMap: (props: {
    lat?: number | null;
    lng?: number | null;
    address?: string | null;
    title?: string;
    logoUrl?: string;
  }) => (
    <div
      data-testid="club-map"
      data-mode={props.lat != null && props.lng != null ? "consent" : "card-only"}
      data-lat={props.lat ?? ""}
      data-lng={props.lng ?? ""}
      data-title={props.title ?? ""}
      data-logo-url={props.logoUrl ?? ""}
    >
      <p>{props.title}</p>
      {props.address ? <p>{props.address}</p> : null}
      <span>Como chegar</span>
    </div>
  ),
}));

vi.mock("next/image", () => ({
  default: (props: {
    src: string;
    alt: string;
    className?: string;
    "data-testid"?: string;
  }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={props.src}
      alt={props.alt}
      className={props.className}
      data-testid={props["data-testid"] ?? "next-image"}
    />
  ),
}));

describe("/associacao Onde estamos", () => {
  beforeEach(() => {
    getPublicModules.mockResolvedValue({ association: true });
    getRequestLocale.mockResolvedValue("pt");
    publicGet.mockResolvedValue({ address: "R. Principal n.º 104, Lobão" });
    getPublicAssociacao.mockResolvedValue({
      association: {
        hours: "Nas noites de evento",
        address: "Rua São Roque 214, 4525-099 Várzea/Canedo",
        instagram: "@associacao_vh",
        whatsapp: "+351912345678",
        clubName: "VH Team Fighters",
      },
      posts: [],
    });
    getSiteContent.mockResolvedValue({
      settings: {
        id: "s1",
        clubName: "VH Team Fighters",
        navigationLinks: [],
        associationAddress: "Rua São Roque 214, 4525-099 Várzea/Canedo",
        associationHours: "Nas noites de evento",
        associationInstagram: "@associacao_vh",
        associationWhatsapp: "+351912345678",
        associationLatitude: 41.001,
        associationLongitude: -8.45,
      },
      pages: {},
      modalities: [],
      faq: [],
    });
  });

  afterEach(() => {
    cleanup();
    vi.resetModules();
  });

  it("uses association coordinates (not the gym) and shows the address only once", async () => {
    const { default: Page } = await import("./page");
    const ui = await Page();
    const { container } = render(ui);

    expect(screen.getByTestId("association-where-we-are")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Onde estamos" })).toBeTruthy();
    expect(
      screen.getByText("A associação fica num local diferente do ginásio."),
    ).toBeTruthy();

    const map = screen.getByTestId("club-map");
    expect(map.getAttribute("data-lat")).toBe("41.001");
    expect(map.getAttribute("data-lng")).toBe("-8.45");
    expect(map.getAttribute("data-lat")).not.toBe("40.9927");

    const address = "Rua São Roque 214, 4525-099 Várzea/Canedo";
    const occurrences = container.textContent?.split(address).length ?? 1;
    expect(occurrences - 1).toBe(1);

    const callout = screen.getByTestId("association-gym-callout");
    expect(callout.textContent).toContain("R. Principal n.º 104, Lobão");
    expect(callout.querySelector('a[href="/contactos"]')).toBeTruthy();
    expect(callout.textContent).toContain("Ver mapa do ginásio");
  });

  it("falls back to the address-only card when coordinates are missing", async () => {
    getSiteContent.mockResolvedValue({
      settings: {
        id: "s1",
        clubName: "VH Team Fighters",
        navigationLinks: [],
        associationAddress: "Rua São Roque 214, 4525-099 Várzea/Canedo",
        associationHours: "Nas noites de evento",
        associationLatitude: null,
        associationLongitude: null,
      },
      pages: {},
      modalities: [],
      faq: [],
    });

    const { default: Page } = await import("./page");
    const ui = await Page();
    render(ui);

    const map = screen.getByTestId("club-map");
    expect(map.getAttribute("data-mode")).toBe("card-only");
    expect(map.getAttribute("data-lat")).toBe("");
    expect(map.textContent).toContain("São Roque");
    expect(map.textContent).toContain("Como chegar");
    expect(screen.getByTestId("association-info-card")).toBeTruthy();
  });

  it("without association logo keeps BrandCover wordmark and map pin /logo.png", async () => {
    const { default: Page } = await import("./page");
    const ui = await Page();
    render(ui);

    const cover = screen.getByTestId("brand-cover");
    expect(cover.textContent).toContain("VH Team Fighters");
    expect(screen.queryByTestId("brand-cover-logo")).toBeNull();
    expect(screen.getByTestId("club-map").getAttribute("data-logo-url")).toBe("/logo.png");
  });

  it("with association logo shows a free-floating crest (história style) and map pin media URL", async () => {
    getSiteContent.mockResolvedValue({
      settings: {
        id: "s1",
        clubName: "VH Team Fighters",
        navigationLinks: [],
        associationAddress: "Rua São Roque 214, 4525-099 Várzea/Canedo",
        associationHours: "Nas noites de evento",
        associationInstagram: "@associacao_vh",
        associationWhatsapp: "+351912345678",
        associationLatitude: 41.001,
        associationLongitude: -8.45,
        associationLogoKey: "branding/assoc-logo.png",
      },
      pages: {},
      modalities: [],
      faq: [],
    });
    getPublicAssociacao.mockResolvedValue({
      association: {
        hours: "Nas noites de evento",
        address: "Rua São Roque 214, 4525-099 Várzea/Canedo",
        instagram: "@associacao_vh",
        whatsapp: "+351912345678",
        clubName: "VH Team Fighters",
        logoKey: "branding/assoc-logo.png",
      },
      posts: [],
    });

    const { default: Page } = await import("./page");
    const ui = await Page();
    render(ui);

    expect(screen.queryByTestId("brand-cover")).toBeNull();
    expect(screen.queryByTestId("brand-cover-logo")).toBeNull();

    const crest = screen.getByTestId("association-hero-crest");
    expect(crest.className).toContain("max-w-[260px]");
    expect(crest.className).toContain("md:max-w-[400px]");
    expect(crest.className).not.toMatch(/border|bg-panel|rounded-2xl/);

    const img = screen.getByTestId("association-hero-logo");
    expect(img.getAttribute("src")).toContain("branding/assoc-logo.png");
    expect(img.getAttribute("alt")).toBe("Logótipo da Associação VH Team Fighters");
    expect(img.className).toContain("object-contain");
    expect(img.className).toContain("mix-blend-lighten");

    const mapLogo = screen.getByTestId("club-map").getAttribute("data-logo-url") ?? "";
    expect(mapLogo).toContain("branding/assoc-logo.png");
    expect(mapLogo).not.toBe("/logo.png");
  });

  it("with a featured event keeps the event card and does not show the logo in the hero", async () => {
    const { lisbonTodayYmd } = await import("@/lib/schedule-week");
    const today = lisbonTodayYmd();

    getSiteContent.mockResolvedValue({
      settings: {
        id: "s1",
        clubName: "VH Team Fighters",
        navigationLinks: [],
        associationAddress: "Rua São Roque 214, 4525-099 Várzea/Canedo",
        associationHours: "Nas noites de evento",
        associationLatitude: 41.001,
        associationLongitude: -8.45,
        associationLogoKey: "branding/assoc-logo.png",
      },
      pages: {},
      modalities: [],
      faq: [],
    });
    getPublicAssociacao.mockResolvedValue({
      association: {
        hours: "Nas noites de evento",
        address: "Rua São Roque 214, 4525-099 Várzea/Canedo",
        clubName: "VH Team Fighters",
        logoKey: "branding/assoc-logo.png",
      },
      posts: [
        {
          id: "p1",
          title: "Noite de boxe",
          description: "Aberta a todos",
          category: "Noite temática",
          imageUrl: "posts/event.jpg",
          eventDate: today,
          eventTimeLabel: "21:00",
          whatsappReservationEnabled: false,
          published: true,
          order: 0,
        },
      ],
    });

    const { default: Page } = await import("./page");
    const ui = await Page();
    render(ui);

    expect(screen.getByTestId("association-featured-event")).toBeTruthy();
    expect(screen.queryByTestId("brand-cover")).toBeNull();
    expect(screen.queryByTestId("association-hero-crest")).toBeNull();
    expect(screen.queryByTestId("association-hero-logo")).toBeNull();
    expect(screen.queryByAltText("Logótipo da Associação VH Team Fighters")).toBeNull();
  });

  describe("«Reservar por WhatsApp» on the featured event", () => {
    async function renderEvent(opts: { enabled: boolean; associationWhatsapp?: string | null; contactPhone?: string | null }) {
      const { lisbonTodayYmd, addDaysYmd } = await import("@/lib/schedule-week");
      publicGet.mockResolvedValue({ address: "R. Principal n.º 104, Lobão", phone: opts.contactPhone ?? null });
      getSiteContent.mockResolvedValue({
        settings: { id: "s1", clubName: "VH Team Fighters", navigationLinks: [], associationWhatsapp: opts.associationWhatsapp ?? null },
        pages: {},
        modalities: [],
        faq: [],
      });
      getPublicAssociacao.mockResolvedValue({
        association: { clubName: "VH Team Fighters", whatsapp: opts.associationWhatsapp ?? null },
        posts: [
          {
            id: "p1",
            title: "Papas de Sarrabulho",
            eventDate: addDaysYmd(lisbonTodayYmd(), 3),
            eventTimeLabel: "20h",
            whatsappReservationEnabled: opts.enabled,
            published: true,
            order: 0,
          },
        ],
      });
      const { default: Page } = await import("./page");
      render(await Page());
      return screen.queryByTestId("association-featured-whatsapp");
    }

    it("appears with the association number from the settings", async () => {
      const link = await renderEvent({ enabled: true, associationWhatsapp: "+351 912 345 678", contactPhone: "+351 937 000 000" });
      expect(link?.getAttribute("href")).toMatch(/^https:\/\/wa\.me\/351912345678\?text=/);
    });

    it("falls back to the contact phone, like the top bar", async () => {
      const link = await renderEvent({ enabled: true, associationWhatsapp: null, contactPhone: "+351 937 000 000" });
      expect(link?.getAttribute("href")).toMatch(/^https:\/\/wa\.me\/351937000000\?text=/);
    });

    it("stays hidden when the event has reservations switched off, or there is no number", async () => {
      expect(await renderEvent({ enabled: false, associationWhatsapp: "+351912345678" })).toBeNull();
      cleanup();
      vi.resetModules();
      expect(await renderEvent({ enabled: true, associationWhatsapp: null, contactPhone: null })).toBeNull();
    });
  });

  describe("next event card follows associationBarDaysBefore", () => {
    async function renderWithEventIn(daysAhead: number, barDays?: number) {
      const { lisbonTodayYmd, addDaysYmd } = await import("@/lib/schedule-week");
      const eventDate = addDaysYmd(lisbonTodayYmd(), daysAhead);
      getSiteContent.mockResolvedValue({
        settings: {
          id: "s1",
          clubName: "VH Team Fighters",
          navigationLinks: [],
          associationLatitude: 41.001,
          associationLongitude: -8.45,
          ...(barDays === undefined ? {} : { associationBarDaysBefore: barDays }),
        },
        pages: {},
        modalities: [],
        faq: [],
      });
      getPublicAssociacao.mockResolvedValue({
        association: { clubName: "VH Team Fighters" },
        posts: [
          {
            id: "p1",
            title: "Noite de boxe",
            eventDate,
            whatsappReservationEnabled: false,
            published: true,
            order: 0,
          },
        ],
      });
      const { default: Page } = await import("./page");
      render(await Page());
    }

    it("shows an event 10 days away when the setting is 10", async () => {
      await renderWithEventIn(10, 10);
      expect(screen.getByTestId("association-featured-event")).toBeTruthy();
    });

    it("hides an event 10 days away with the default window (7 days)", async () => {
      await renderWithEventIn(10);
      expect(screen.queryByTestId("association-featured-event")).toBeNull();
    });

    it("hides the card when the setting is 0, even for an event today", async () => {
      await renderWithEventIn(0, 0);
      expect(screen.queryByTestId("association-featured-event")).toBeNull();
    });
  });
});
