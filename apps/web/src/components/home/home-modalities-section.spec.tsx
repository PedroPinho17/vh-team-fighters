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

  it("renders only the featured modalities, in order, and keeps «Ver modalidades»", () => {
    render(<HomeModalitiesSection locale="pt" modalities={pickHomeFeatured(all)} />);
    const titles = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(titles).toEqual(["KICKBOXING", "MMA"]);
    expect(screen.getByRole("link", { name: "Ver modalidades" }).getAttribute("href")).toBe(
      "/modalidades",
    );
  });

  it("falls back to the first three when none is featured", () => {
    const none = all.map((m) => ({ ...m, featuredOnHome: false }));
    render(<HomeModalitiesSection locale="pt" modalities={pickHomeFeatured(none)} />);
    const titles = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(titles).toEqual(["BOXE", "KICKBOXING", "MUAY-THAI"]);
  });
});
