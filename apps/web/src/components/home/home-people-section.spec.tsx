// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { pickHomeFeatured } from "@vh/shared";
import { HomePeopleSection } from "./home-people-section";
import type { HomePerson } from "./types";

vi.mock("next/image", () => ({
  default: (props: { alt: string; className?: string; src: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={props.alt} className={props.className} src={props.src} />
  ),
}));

afterEach(cleanup);

const person = (
  id: string,
  name: string,
  extras: Partial<HomePerson> = {},
): HomePerson => ({
  id,
  name,
  role: "COACH",
  bio: `Bio de ${name}`,
  photoKey: null,
  featuredOnHome: false,
  ...extras,
});

describe("HomePeopleSection", () => {
  it("hides the whole section when there is nobody to show", () => {
    const { container } = render(
      <HomePeopleSection locale="pt" coaches={[]} fighters={[]} />,
    );
    expect(container.innerHTML).toBe("");
  });

  it("merges coaches and athletes into one grid with role badges", () => {
    render(
      <HomePeopleSection
        locale="pt"
        coaches={pickHomeFeatured([person("c1", "Ana")])}
        fighters={pickHomeFeatured([person("f1", "Eva", { role: "FIGHTER" })])}
      />,
    );
    expect(screen.getByRole("heading", { name: "A nossa equipa" })).toBeTruthy();
    expect(screen.getByText("Coach")).toBeTruthy();
    expect(screen.getByText("Atleta")).toBeTruthy();
    expect(screen.getAllByTestId("home-person-card")).toHaveLength(2);
    expect(screen.getByTestId("home-people-see-all")).toBeTruthy();
  });

  it("marks the founder as Head coach when ids match (homonyms safe)", () => {
    render(
      <HomePeopleSection
        locale="pt"
        coaches={pickHomeFeatured([
          person("c1", "Vítor Hugo"),
          person("c2", "Vítor Hugo"),
        ])}
        fighters={[]}
        founderId="c2"
      />,
    );
    const badges = screen.getAllByText(/Head coach|Coach/);
    expect(screen.getByText("Head coach")).toBeTruthy();
    expect(badges.filter((el) => el.textContent === "Coach").length).toBeGreaterThanOrEqual(1);
  });

  it("lists all modalities under the photo without +N truncation", () => {
    render(
      <HomePeopleSection
        locale="pt"
        coaches={pickHomeFeatured([
          person("c1", "Ana", {
            featuredOnHome: true,
            modalities: [
              { id: "1", name: "Boxe", slug: "boxe" },
              { id: "2", name: "Kick", slug: "kick" },
              { id: "3", name: "BJJ", slug: "bjj" },
              { id: "4", name: "MMA", slug: "mma" },
            ],
          }),
        ])}
        fighters={[]}
      />,
    );
    expect(screen.getByTestId("home-person-modalities").textContent).toBe(
      "Boxe, Kick, BJJ, MMA",
    );
    expect(screen.queryByText("+1")).toBeNull();
  });

  it("shows role badge, name and title snippet below the photo", () => {
    render(
      <HomePeopleSection
        locale="pt"
        coaches={pickHomeFeatured([
          person("c1", "Ana", {
            featuredOnHome: true,
            titles: ["Campeã nacional"],
            bio: "Primeira linha • Segunda conquista • Terceira nota",
          }),
        ])}
        fighters={[]}
      />,
    );
    expect(screen.getByText("Coach")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Ana" })).toBeTruthy();
    expect(screen.getByTestId("home-person-snippet").textContent).toBe("Campeã nacional");
    expect(screen.queryByText(/Primeira linha/)).toBeNull();
  });

  it("hides the see-all card when neither team path is in the public menu", () => {
    const fighters = pickHomeFeatured([person("f1", "Eva", { role: "FIGHTER" })]);
    render(
      <HomePeopleSection
        locale="pt"
        coaches={[]}
        fighters={fighters}
        publicNavPaths={new Set(["/horarios"])}
      />,
    );
    expect(screen.queryByTestId("home-people-see-all")).toBeNull();
  });

  it("links the see-all card to /coaches when available", () => {
    render(
      <HomePeopleSection
        locale="pt"
        coaches={pickHomeFeatured([person("c1", "Ana")])}
        fighters={[]}
      />,
    );
    expect(screen.getByTestId("home-people-see-all").getAttribute("href")).toBe("/coaches");
  });
});
