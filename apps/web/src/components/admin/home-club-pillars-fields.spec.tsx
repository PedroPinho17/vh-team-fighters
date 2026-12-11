// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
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

  it("icon picker is one tab stop per card and arrow keys move and select", () => {
    const onChange = vi.fn();
    render(
      <HomeClubPillarsFields
        values={homeClubPillarsDefaults()}
        onChange={onChange}
        onResetDefaults={vi.fn()}
      />,
    );
    const group = screen.getByRole("radiogroup", { name: "Ícone do cartão 1" });
    const radios = within(group).getAllByRole("radio");
    const checked = radios.filter((r) => r.getAttribute("aria-checked") === "true");
    expect(checked).toHaveLength(1);
    expect(checked[0].getAttribute("aria-label")).toBe("Mira");
    expect(radios.filter((r) => r.tabIndex === 0)).toEqual(checked);

    fireEvent.keyDown(checked[0], { key: "ArrowRight" });
    expect(onChange).toHaveBeenLastCalledWith("clubPillar1Icon", "sparkles");
    expect(document.activeElement).toBe(radios[1]);

    fireEvent.keyDown(checked[0], { key: "ArrowLeft" });
    expect(onChange).toHaveBeenLastCalledWith("clubPillar1Icon", "medal");

    fireEvent.keyDown(checked[0], { key: "End" });
    expect(onChange).toHaveBeenLastCalledWith("clubPillar1Icon", "medal");
  });

  it("preview falls back to the original text when a field is blank", () => {
    render(
      <HomeClubPillarsFields
        values={{ ...homeClubPillarsDefaults(), clubPillar1Title: "   " }}
        onChange={vi.fn()}
        onResetDefaults={vi.fn()}
      />,
    );
    const preview = screen.getByTestId("home-club-pillars-preview");
    expect(within(preview).getByText("Técnica")).toBeTruthy();
  });
});
