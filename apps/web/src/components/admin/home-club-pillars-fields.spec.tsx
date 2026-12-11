// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  HomeClubPillarsFields,
  homeClubPillarsDefaults,
} from "./home-club-pillars-fields";

afterEach(cleanup);

describe("HomeClubPillarsFields", () => {
  it("renders three pillar editors, preview and reset action", () => {
    const onChange = vi.fn();
    const onResetDefaults = vi.fn();
    render(
      <HomeClubPillarsFields
        values={homeClubPillarsDefaults()}
        onChange={onChange}
        onResetDefaults={onResetDefaults}
      />,
    );
    expect(screen.getByRole("heading", { name: "O clube" })).toBeTruthy();
    expect(screen.getByLabelText(/Título da secção/)).toBeTruthy();
    expect(screen.getByTestId("home-club-pillars-preview")).toBeTruthy();
    expect(screen.getAllByTestId("home-club-pillar-preview")).toHaveLength(3);
    expect(screen.getByText("Técnica")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Repor textos originais" }));
    expect(onResetDefaults).toHaveBeenCalledTimes(1);
  });

  it("calls onChange when a pillar title is edited", () => {
    const onChange = vi.fn();
    render(
      <HomeClubPillarsFields
        values={homeClubPillarsDefaults()}
        onChange={onChange}
        onResetDefaults={vi.fn()}
      />,
    );
    fireEvent.change(document.getElementById("clubPillar1Title") as HTMLInputElement, {
      target: { value: "Base técnica" },
    });
    expect(onChange).toHaveBeenCalledWith("clubPillar1Title", "Base técnica");
  });
});
