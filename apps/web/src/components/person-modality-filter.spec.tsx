// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PersonModalityFilter } from "./person-modality-filter";

afterEach(cleanup);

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
      />,
    );
    expect(container.innerHTML).toBe("");
  });

  it("renders chips that keep lang and set modality", () => {
    render(
      <PersonModalityFilter
        path="/lutadores"
        options={[
          { slug: "boxe", name: "Boxe" },
          { slug: "kick", name: "Kick" },
        ]}
        activeSlug="boxe"
        lang="en"
        allLabel="All"
        filterLabel="Filter"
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
