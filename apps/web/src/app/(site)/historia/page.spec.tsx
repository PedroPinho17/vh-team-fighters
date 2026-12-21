/** @vitest-environment jsdom */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const publicGet = vi.hoisted(() => vi.fn());

vi.mock("@/lib/api", () => ({ publicGet }));
vi.mock("@/lib/locale-server", () => ({ getRequestLocale: vi.fn(async () => "pt" as const) }));
vi.mock("@/lib/modules", () => ({ getPublicModules: vi.fn(async () => ({ history: true })) }));
vi.mock("@/lib/branding", () => ({ getBranding: vi.fn(async () => ({ logoUrl: null })) }));
vi.mock("@/lib/site-content", () => ({
  getSiteContent: vi.fn(async () => ({ settings: { clubName: "Clube" } })),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

const leadership = {
  id: "l1",
  leadershipTitle: "Quem lidera o clube",
  leadershipIntro: null,
  presidentName: "Rita Presidente",
  presidentRoleLabel: null,
  presidentQuote: null,
  presidentPhotoKey: null,
  showFounder: false,
  founderBlurb: null,
};

const payload = (milestones: unknown[]) => ({
  page: { title: "História" },
  foundedYear: 2010,
  founderName: null,
  founder: null,
  milestones,
  leadership,
});

async function renderPage() {
  const { default: Page } = await import("./page");
  render(await Page());
}

const before = (a: HTMLElement, b: HTMLElement) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

describe("public /historia page", () => {
  beforeEach(() => publicGet.mockReset());
  afterEach(cleanup);

  it("shows who leads the club before the timeline", async () => {
    publicGet.mockResolvedValue(
      payload([{ id: "m1", year: 2010, title: "Fundação", body: "O início.", imageKey: null, sortOrder: 0 }]),
    );
    await renderPage();
    const leadershipHeading = screen.getByRole("heading", { name: "Quem lidera o clube" });
    const timeline = screen.getByTestId("history-timeline");
    expect(before(leadershipHeading, timeline)).toBe(true);
    expect(before(screen.getByTestId("history-leadership"), timeline)).toBe(true);
  });

  it("keeps that order with an empty timeline too", async () => {
    publicGet.mockResolvedValue(payload([]));
    await renderPage();
    const leadershipHeading = screen.getByRole("heading", { name: "Quem lidera o clube" });
    const timelineHeading = screen.getByRole("heading", { name: "Linha temporal" });
    expect(before(leadershipHeading, timelineHeading)).toBe(true);
  });
});
