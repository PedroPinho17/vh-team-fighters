import { Suspense, isValidElement, type ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** Paths the hero needs; every other public request never answers in these tests. */
const HERO_PATHS = ["/api/public/home", "/api/public/schedule"];

const publicGet = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api", () => ({ publicGet }));
vi.mock("@/lib/locale-server", () => ({ getRequestLocale: async () => "pt" }));
vi.mock("@/lib/site-content", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/site-content")>();
  return {
    ...actual,
    getSiteContent: async () => actual.EMPTY_SITE_CONTENT,
    getPublicSponsors: async () => [],
  };
});

import HomePage from "./page";
import { HomeHero } from "@/components/home/home-hero";
import { HomeBelowFold } from "@/components/home/home-below-fold";
import { HomeSectionsSkeleton } from "@/components/home/home-sections-skeleton";
import { EMPTY_SITE_CONTENT } from "@/lib/site-content";
import { scheduleExceptionQueryRange } from "@/lib/schedule-week";

function calledPaths(): string[] {
  return publicGet.mock.calls.map((call) => String(call[0]));
}

describe("home page streaming", () => {
  beforeEach(() => {
    publicGet.mockReset();
    publicGet.mockImplementation((path: string) => {
      if (path === "/api/public/home") return Promise.resolve({ heroTitle: "VH" });
      if (path === "/api/public/schedule") return Promise.resolve([]);
      return new Promise(() => {});
    });
  });

  it("renders the hero without waiting for any below-the-fold request", async () => {
    const tree = (await HomePage()) as ReactElement<{ children: ReactElement[] }>;
    expect(isValidElement(tree)).toBe(true);
    expect(calledPaths().sort()).toEqual([...HERO_PATHS].sort());

    const [hero, boundary] = tree.props.children as [
      ReactElement,
      ReactElement<{ fallback: ReactElement; children: ReactElement }>,
    ];
    expect(hero.type).toBe(HomeHero);
    expect(boundary.type).toBe(Suspense);
    expect(boundary.props.fallback.type).toBe(HomeSectionsSkeleton);
    expect(boundary.props.children.type).toBe(HomeBelowFold);
  });

  it("the sections reuse the hero's /home and /schedule data instead of asking again", async () => {
    publicGet.mockImplementation(() => Promise.resolve([]));
    const range = scheduleExceptionQueryRange(undefined, 7);
    await HomeBelowFold({
      locale: "pt",
      content: EMPTY_SITE_CONTENT,
      home: null,
      slots: [],
      exceptionRange: range,
    });
    const paths = calledPaths();
    for (const heroPath of HERO_PATHS) expect(paths).not.toContain(heroPath);
    expect(paths).toContain("/api/public/people?role=FIGHTER");
    expect(paths).toContain("/api/public/people?role=COACH");
    expect(paths).toContain(
      `/api/public/schedule-exceptions?from=${range.from}&to=${range.to}`,
    );
  });
});
