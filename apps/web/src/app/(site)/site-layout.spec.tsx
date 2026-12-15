import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { addDaysYmd, lisbonTodayYmd } from "@/lib/schedule-week";

const { getPublicAssociacao, siteSettings, requestCookies } = vi.hoisted(() => ({
  getPublicAssociacao: vi.fn(),
  siteSettings: { current: { clubName: "VH Team Fighters" } as Record<string, unknown> },
  requestCookies: { current: {} as Record<string, string> },
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name in requestCookies.current ? { name, value: requestCookies.current[name] } : undefined,
  }),
}));

vi.mock("@/components/association-announcement-bar", () => ({
  AssociationAnnouncementBar: (props: { title: string }) => (
    <div data-testid="association-announcement-bar" data-title={props.title} />
  ),
}));
vi.mock("@/components/site-header", () => ({
  SiteHeader: () => <header data-testid="site-header" />,
}));
vi.mock("@/components/site-footer", () => ({
  SiteFooter: () => <footer data-testid="site-footer" />,
}));
vi.mock("@/components/public-chat-widget-loader", () => ({
  PublicChatWidgetLoader: () => null,
}));
vi.mock("@/lib/branding", () => ({ getBranding: async () => ({ logoUrl: "/logo.png" }) }));
vi.mock("@/lib/api", () => ({ publicGet: async () => ({ phone: "917000000" }) }));
vi.mock("@/lib/modules", () => ({
  getPublicModules: async () => ({
    association: true,
    sponsors: false,
    enrollments: true,
    public_chat: false,
  }),
}));
vi.mock("@/lib/nav-api", () => ({ getPublicNav: async () => null }));
vi.mock("@/lib/nav-content", () => ({
  getNavContentFlags: async () => ({}),
  sponsorsFlag: () => undefined,
}));
vi.mock("@/lib/locale-server", () => ({ getRequestLocale: async () => "pt" }));
vi.mock("@/lib/site-content", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/site-content")>()),
  getSiteContent: async () => ({ settings: siteSettings.current, pages: [] }),
  getPublicSponsors: async () => [],
  getPublicAssociacao,
}));

import SiteLayout from "./layout";

function eventIn(days: number) {
  return {
    id: `evt-${days}`,
    title: "Noite da Francesinha",
    published: true,
    eventDate: addDaysYmd(lisbonTodayYmd(), days),
    eventTimeLabel: "20h",
    whatsappReservationEnabled: false,
    imageUrl: null,
    category: "NOITE_TEMATICA",
  };
}

async function renderLayout() {
  const tree = await SiteLayout({ children: <p data-testid="page">conteúdo</p> });
  return renderToStaticMarkup(tree);
}

describe("SiteLayout announcement bar", () => {
  beforeEach(() => {
    getPublicAssociacao.mockReset();
    siteSettings.current = { clubName: "VH Team Fighters" };
    requestCookies.current = {};
  });

  it("leaves the bar out when the cookie dismisses this event in this state", async () => {
    getPublicAssociacao.mockResolvedValue({ association: null, posts: [eventIn(3)] });
    requestCookies.current = { vh_assoc_dismissed: "evt-3:soon" };
    const html = await renderLayout();
    expect(html).not.toContain("association-announcement-bar");
    expect(html.startsWith('<header data-testid="site-header"')).toBe(true);
  });

  it("keeps the bar closed for the event (also with an older id:state cookie), not for the next one", async () => {
    getPublicAssociacao.mockResolvedValue({ association: null, posts: [eventIn(1)] });
    requestCookies.current = { vh_assoc_dismissed: "evt-1:soon" };
    expect(await renderLayout()).not.toContain("association-announcement-bar");
    requestCookies.current = { vh_assoc_dismissed: "evt-0" };
    expect(await renderLayout()).toContain("association-announcement-bar");
  });

  it("renders the bar above the header when an event is within 7 days", async () => {
    getPublicAssociacao.mockResolvedValue({ association: null, posts: [eventIn(3)] });
    const html = await renderLayout();
    const barIdx = html.indexOf('data-testid="association-announcement-bar"');
    const headerIdx = html.indexOf('data-testid="site-header"');
    expect(barIdx).toBeGreaterThan(-1);
    expect(headerIdx).toBeGreaterThan(barIdx);
    expect(html.indexOf('data-testid="page"')).toBeGreaterThan(headerIdx);
  });

  it("renders nothing above the header when the next event is more than 7 days away", async () => {
    getPublicAssociacao.mockResolvedValue({ association: null, posts: [eventIn(9)] });
    const html = await renderLayout();
    expect(html).not.toContain("association-announcement-bar");
    expect(html.startsWith('<header data-testid="site-header"')).toBe(true);
  });

  it("follows associationBarDaysBefore from the settings", async () => {
    siteSettings.current = { clubName: "VH Team Fighters", associationBarDaysBefore: 10 };
    getPublicAssociacao.mockResolvedValue({ association: null, posts: [eventIn(9)] });
    expect(await renderLayout()).toContain("association-announcement-bar");

    siteSettings.current = { clubName: "VH Team Fighters", associationBarDaysBefore: 2 };
    getPublicAssociacao.mockResolvedValue({ association: null, posts: [eventIn(3)] });
    expect(await renderLayout()).not.toContain("association-announcement-bar");
  });

  it("hides the bar when associationBarDaysBefore is 0", async () => {
    siteSettings.current = { clubName: "VH Team Fighters", associationBarDaysBefore: 0 };
    getPublicAssociacao.mockResolvedValue({ association: null, posts: [eventIn(0)] });
    expect(await renderLayout()).not.toContain("association-announcement-bar");
  });

  it("renders nothing above the header when there are no events", async () => {
    getPublicAssociacao.mockResolvedValue({ association: null, posts: [] });
    const html = await renderLayout();
    expect(html).not.toContain("association-announcement-bar");
    expect(html.startsWith('<header data-testid="site-header"')).toBe(true);
  });
});
