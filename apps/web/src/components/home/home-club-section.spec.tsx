// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { HomeClubSection } from "./home-club-section";

afterEach(cleanup);

describe("HomeClubSection", () => {
  it("renders intro, history link and the three pillar cards from UI_COPY when CMS is empty", () => {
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

  it("renders saved CMS heading, link label and pillar texts", () => {
    render(
      <HomeClubSection
        locale="pt"
        intro="Intro CMS"
        showHistoryLink
        heading="O nosso clube"
        linkLabel="Lê a história"
        pillars={[
          { icon: "dumbbell", title: "Base técnica", text: "Progressão clara." },
          { icon: "flame", title: "Forma física", text: "Resistência no ringue." },
          { icon: "trophy", title: "Cabeça fria", text: "Foco em competição." },
        ]}
      />,
    );
    expect(screen.getByRole("heading", { name: "O nosso clube" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Lê a história/ })).toBeTruthy();
    expect(screen.getByText("Base técnica")).toBeTruthy();
    expect(screen.getByText("Progressão clara.")).toBeTruthy();
    expect(screen.getByText("Forma física")).toBeTruthy();
    expect(screen.getByText("Cabeça fria")).toBeTruthy();
    expect(screen.queryByText("Técnica")).toBeNull();
  });

  it("falls back per field when a saved value is blank and safely resolves unknown icons", () => {
    render(
      <HomeClubSection
        locale="pt"
        intro="Intro"
        showHistoryLink
        heading="  "
        linkLabel={null}
        pillars={[
          { icon: "not-a-real-icon", title: "", text: "Só o texto 1" },
          { icon: "shield", title: "Só o título 2", text: null },
          { icon: null, title: null, text: null },
        ]}
      />,
    );
    expect(screen.getByRole("heading", { name: "O clube" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Conhece a nossa história/ })).toBeTruthy();
    expect(screen.getByText("Técnica")).toBeTruthy();
    expect(screen.getByText("Só o texto 1")).toBeTruthy();
    expect(screen.getByText("Só o título 2")).toBeTruthy();
    expect(screen.getByText("Mentalidade")).toBeTruthy();
  });
});
