/** @vitest-environment jsdom */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getSiteContent = vi.hoisted(() => vi.fn());
const getRequestLocale = vi.hoisted(() => vi.fn(async () => "pt" as const));
const publicGet = vi.hoisted(() => vi.fn());

vi.mock("@/lib/site-content", async () => {
  const actual = await vi.importActual<typeof import("@/lib/site-content")>("@/lib/site-content");
  return { ...actual, getSiteContent };
});
vi.mock("@/lib/locale-server", () => ({ getRequestLocale }));
vi.mock("@/lib/api", () => ({ publicGet }));
vi.mock("@/components/fighters-roster", () => ({
  FightersRoster: () => <div data-testid="fighters-roster" />,
}));
vi.mock("@/components/person-modality-filter", () => ({
  PersonModalityFilter: () => <div data-testid="fighters-filter" />,
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: unknown }) => (
    <a href={href} {...rest}>
      {children as never}
    </a>
  ),
}));

function fighter(id: string, name: string) {
  return {
    id,
    name,
    bio: "",
    role: "FIGHTER",
    published: true,
    modalities: [],
  };
}

describe("/lutadores header KPIs", () => {
  beforeEach(() => {
    getRequestLocale.mockResolvedValue("pt");
    getSiteContent.mockResolvedValue({
      settings: {
        id: "s1",
        clubName: "VH Team Fighters",
        navigationLinks: [],
        fightersWorldTitlesCount: 2,
        fightersWorldTitlesLabel: null,
      },
      pages: {},
      modalities: [],
      faq: [],
    });
    publicGet.mockResolvedValue([fighter("1", "Ana"), fighter("2", "Bruno")]);
  });

  afterEach(() => {
    cleanup();
    vi.resetModules();
  });

  it("shows athletes + world titles with number above label", async () => {
    const { default: Page } = await import("./page");
    const ui = await Page({ searchParams: Promise.resolve({}) });
    render(ui);

    const kpis = screen.getByTestId("fighters-kpis");
    expect(kpis.textContent).toMatch(/2\s*atletas/);
    expect(kpis.textContent).toMatch(/2\s*títulos mundiais/);
    expect(kpis.innerHTML.indexOf(">2<")).toBeLessThan(kpis.innerHTML.indexOf("atletas"));
  });

  it("uses singular atleta for one fighter", async () => {
    publicGet.mockResolvedValue([fighter("1", "Ana")]);
    getSiteContent.mockResolvedValue({
      settings: {
        id: "s1",
        clubName: "VH",
        navigationLinks: [],
        fightersWorldTitlesCount: null,
        fightersWorldTitlesLabel: null,
      },
      pages: {},
      modalities: [],
      faq: [],
    });
    const { default: Page } = await import("./page");
    render(await Page({ searchParams: Promise.resolve({}) }));
    expect(screen.getByTestId("fighters-kpis").textContent).toMatch(/1\s*atleta/);
    expect(screen.getByTestId("fighters-kpis").textContent).not.toMatch(/títulos/);
  });

  it("hides the titles stat when count is empty", async () => {
    getSiteContent.mockResolvedValue({
      settings: {
        id: "s1",
        clubName: "VH",
        navigationLinks: [],
        fightersWorldTitlesCount: null,
        fightersWorldTitlesLabel: "world titles",
      },
      pages: {},
      modalities: [],
      faq: [],
    });
    const { default: Page } = await import("./page");
    render(await Page({ searchParams: Promise.resolve({}) }));
    expect(screen.getByTestId("fighters-kpis").textContent).toMatch(/atletas/);
    expect(screen.getByTestId("fighters-kpis").textContent).not.toMatch(/world titles/);
  });

  it("shows only titles when there are no fighters but count is set", async () => {
    publicGet.mockResolvedValue([]);
    getSiteContent.mockResolvedValue({
      settings: {
        id: "s1",
        clubName: "VH",
        navigationLinks: [],
        fightersWorldTitlesCount: 5,
        fightersWorldTitlesLabel: "títulos mundiais",
      },
      pages: {},
      modalities: [],
      faq: [],
    });
    const { default: Page } = await import("./page");
    render(await Page({ searchParams: Promise.resolve({}) }));
    const kpis = screen.getByTestId("fighters-kpis");
    expect(kpis.textContent).toMatch(/5\s*títulos mundiais/);
    expect(kpis.textContent).not.toMatch(/atleta/);
  });

  it("hides the whole KPI block when there are no fighters and no count", async () => {
    publicGet.mockResolvedValue([]);
    getSiteContent.mockResolvedValue({
      settings: {
        id: "s1",
        clubName: "VH",
        navigationLinks: [],
        fightersWorldTitlesCount: null,
      },
      pages: {},
      modalities: [],
      faq: [],
    });
    const { default: Page } = await import("./page");
    render(await Page({ searchParams: Promise.resolve({}) }));
    expect(screen.queryByTestId("fighters-kpis")).toBeNull();
  });

  it("uses the custom label when provided", async () => {
    getSiteContent.mockResolvedValue({
      settings: {
        id: "s1",
        clubName: "VH",
        navigationLinks: [],
        fightersWorldTitlesCount: 3,
        fightersWorldTitlesLabel: "campeonatos do mundo",
      },
      pages: {},
      modalities: [],
      faq: [],
    });
    const { default: Page } = await import("./page");
    render(await Page({ searchParams: Promise.resolve({}) }));
    expect(screen.getByTestId("fighters-kpis").textContent).toMatch(
      /3\s*campeonatos do mundo/,
    );
  });
});
