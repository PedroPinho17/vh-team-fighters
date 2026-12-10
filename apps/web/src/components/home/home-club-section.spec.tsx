// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { HomeClubSection } from "./home-club-section";

afterEach(cleanup);

describe("HomeClubSection", () => {
  it("renders intro, history link and the three pillar cards", () => {
    render(
      <HomeClubSection
        locale="pt"
        intro="O ginásio de combate em Lobão."
        showHistoryLink
      />,
    );
    expect(screen.getByRole("heading", { name: "O clube" })).toBeTruthy();
    expect(screen.getByText("O ginásio de combate em Lobão.")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Conhece a nossa história/ })).toBeTruthy();
    expect(screen.getByTestId("home-club-pillars")).toBeTruthy();
    expect(screen.getAllByTestId("home-club-pillar")).toHaveLength(3);
    expect(screen.getByText("Técnica")).toBeTruthy();
    expect(screen.getByText("Condição física")).toBeTruthy();
    expect(screen.getByText("Mentalidade")).toBeTruthy();
  });

  it("hides the history link when the module is off", () => {
    render(
      <HomeClubSection locale="pt" intro="Intro" showHistoryLink={false} />,
    );
    expect(screen.queryByRole("link", { name: /Conhece a nossa história/ })).toBeNull();
  });
});
