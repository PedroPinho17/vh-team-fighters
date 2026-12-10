// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PersonModalityFilter } from "./person-modality-filter";

afterEach(cleanup);

const twoOptions = [
  { slug: "boxe", name: "Boxe" },
  { slug: "kick", name: "Kick" },
];

describe("PersonModalityFilter", () => {
  it("hides when fewer than two modalities have people", () => {
    const { container } = render(
      <PersonModalityFilter
        path="/coaches"
        options={[{ slug: "boxe", name: "Boxe" }]}
        activeSlug={null}
        lang={null}
        allLabel="Todas"
        filterLabel="Filtrar"
        peopleCount={5}
      />,
    );
    expect(container.innerHTML).toBe("");
  });

  it("hides when peopleCount is below 3 even with enough modalities", () => {
    const { container } = render(
      <PersonModalityFilter
        path="/lutadores"
        options={twoOptions}
        activeSlug={null}
        lang={null}
        allLabel="Todas"
        filterLabel="Filtrar"
        peopleCount={2}
      />,
    );
    expect(container.innerHTML).toBe("");
  });

  it("renders chips that keep lang and set modality when peopleCount >= 3", () => {
    render(
      <PersonModalityFilter
        path="/lutadores"
        options={twoOptions}
        activeSlug="boxe"
        lang="en"
        allLabel="All"
        filterLabel="Filter"
        peopleCount={3}
      />,
    );
    expect(screen.getByRole("link", { name: "All" }).getAttribute("href")).toBe(
      "/lutadores?lang=en",
    );
    expect(screen.getByRole("link", { name: "Boxe" }).getAttribute("href")).toBe(
      "/lutadores?lang=en&modality=boxe",
    );
    expect(screen.getByRole("link", { name: "Boxe" }).getAttribute("aria-current")).toBe("page");
  });
});
