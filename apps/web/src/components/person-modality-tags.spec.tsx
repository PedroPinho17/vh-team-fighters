// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PersonModalityTags } from "./person-modality-tags";

afterEach(cleanup);

describe("PersonModalityTags", () => {
  it("shows the principal prominently and secondary tags", () => {
    render(
      <PersonModalityTags
        modalities={[
          { id: "1", name: "Boxe", slug: "boxe" },
          { id: "2", name: "Kick", slug: "kick" },
        ]}
        label="Modalidades"
        moreLabel={(n) => `+${n}`}
      />,
    );
    expect(screen.getByText("Boxe")).toBeTruthy();
    expect(screen.getByText("Kick")).toBeTruthy();
  });

  it("caps visible secondaries at 2 and shows +N", () => {
    render(
      <PersonModalityTags
        modalities={[
          { id: "1", name: "A", slug: "a" },
          { id: "2", name: "B", slug: "b" },
          { id: "3", name: "C", slug: "c" },
          { id: "4", name: "D", slug: "d" },
          { id: "5", name: "E", slug: "e" },
        ]}
        label="Modalidades"
        moreLabel={(n) => `+${n}`}
      />,
    );
    expect(screen.getByText("A")).toBeTruthy();
    expect(screen.getByText("B")).toBeTruthy();
    expect(screen.getByText("C")).toBeTruthy();
    expect(screen.queryByText("D")).toBeNull();
    expect(screen.getByText("+2")).toBeTruthy();
  });

  it("can hide the +N overflow badge (Home)", () => {
    render(
      <PersonModalityTags
        modalities={[
          { id: "1", name: "A", slug: "a" },
          { id: "2", name: "B", slug: "b" },
          { id: "3", name: "C", slug: "c" },
          { id: "4", name: "D", slug: "d" },
        ]}
        label="Modalidades"
        moreLabel={(n) => `+${n}`}
        showOverflow={false}
      />,
    );
    expect(screen.getByText("A")).toBeTruthy();
    expect(screen.getByText("B")).toBeTruthy();
    expect(screen.getByText("C")).toBeTruthy();
    expect(screen.queryByText("D")).toBeNull();
    expect(screen.queryByText("+1")).toBeNull();
  });

  it("showAll + secondaryOnly lists every secondary without +N", () => {
    render(
      <PersonModalityTags
        modalities={[
          { id: "1", name: "A", slug: "a" },
          { id: "2", name: "B", slug: "b" },
          { id: "3", name: "C", slug: "c" },
          { id: "4", name: "D", slug: "d" },
          { id: "5", name: "E", slug: "e" },
        ]}
        label="Também treina"
        moreLabel={(n) => `+${n}`}
        showAll
        secondaryOnly
      />,
    );
    expect(screen.queryByText("A")).toBeNull();
    expect(screen.getByText("B")).toBeTruthy();
    expect(screen.getByText("C")).toBeTruthy();
    expect(screen.getByText("D")).toBeTruthy();
    expect(screen.getByText("E")).toBeTruthy();
    expect(screen.queryByText(/\+\d/)).toBeNull();
  });

  it("renders nothing when there are no modalities", () => {
    const { container } = render(
      <PersonModalityTags modalities={[]} label="Modalidades" moreLabel={(n) => `+${n}`} />,
    );
    expect(container.innerHTML).toBe("");
  });
});
