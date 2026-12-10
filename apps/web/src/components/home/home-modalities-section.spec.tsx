// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { pickHomeFeatured } from "@vh/shared";
import type { Modality } from "@/lib/site-content";
import { HomeModalitiesSection } from "./home-modalities-section";

afterEach(cleanup);

const modality = (id: string, order: number, featuredOnHome = false): Modality => ({
  id,
  slug: id,
  name: id.toUpperCase(),
  shortDescription: `Sobre ${id}`,
  order,
  published: true,
  featuredOnHome,
});

describe("HomeModalitiesSection with the homepage selection", () => {
  const all = [
    modality("boxe", 1),
    modality("kickboxing", 2, true),
    modality("muay-thai", 3),
    modality("mma", 4, true),
    modality("jiu-jitsu", 5),
  ];

  it("renders featured modalities and a counted see-all link", () => {
    render(
      <HomeModalitiesSection
        locale="pt"
        modalities={pickHomeFeatured(all)}
        totalCount={all.length}
        slots={[]}
      />,
    );
    const titles = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(titles).toEqual(["KICKBOXING", "MMA"]);
    expect(screen.getByRole("link", { name: "Ver as 5 modalidades" }).getAttribute("href")).toBe(
      "/modalidades",
    );
  });

  it("falls back to the first three when none is featured", () => {
    const none = all.map((m) => ({ ...m, featuredOnHome: false }));
    render(
      <HomeModalitiesSection
        locale="pt"
        modalities={pickHomeFeatured(none)}
        totalCount={none.length}
        slots={[]}
      />,
    );
    const titles = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(titles).toEqual(["BOXE", "KICKBOXING", "MUAY-THAI"]);
  });

  it("shows a clock schedule line when slots match the modality", () => {
    render(
      <HomeModalitiesSection
        locale="pt"
        modalities={[modality("boxe", 1, true)]}
        totalCount={1}
        slots={[
          {
            id: "1",
            day: "MONDAY",
            startTime: "18:30",
            endTime: "20:00",
            modality: "BOXE",
            modalities: [{ id: "boxe", name: "BOXE", slug: "boxe" }],
          },
          {
            id: "2",
            day: "FRIDAY",
            startTime: "18:30",
            endTime: "20:00",
            modality: "BOXE",
            modalities: [{ id: "boxe", name: "BOXE", slug: "boxe" }],
          },
        ]}
      />,
    );
    expect(screen.getByText(/Seg–Sex · 18:30–20:00/)).toBeTruthy();
  });
});
