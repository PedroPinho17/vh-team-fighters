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

  it("hides a block when that role has no people (keeps the other)", () => {
    render(
      <HomePeopleSection
        locale="pt"
        coaches={pickHomeFeatured([person("c1", "Ana")])}
        fighters={[]}
      />,
    );
    expect(screen.getByRole("heading", { name: "Coaches" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Lutadores" })).toBeNull();
    const link = screen.getByRole("link", { name: /ver todos/i });
    expect(link.getAttribute("href")).toBe("/coaches");
    expect(link.className).toMatch(/whitespace-nowrap/);
    expect(link.className).toMatch(/shrink-0/);
  });

  it("uses a wider featured card when there is a single coach", () => {
    render(
      <HomePeopleSection
        locale="pt"
        coaches={pickHomeFeatured([
          person("c1", "Ana", {
            featuredOnHome: true,
            modalityName: "Muay Thai",
            bio: "Treinadora principal.",
          }),
        ])}
        fighters={[]}
      />,
    );
    expect(screen.getByTestId("home-person-featured")).toBeTruthy();
    expect(screen.getByText("Muay Thai")).toBeTruthy();
    expect(screen.getByText("Treinadora principal.")).toBeTruthy();
    expect(screen.queryByTestId("home-person-card")).toBeNull();
  });

  it("shows primary + up to 2 secondary modalities without +N on Home", () => {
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
    expect(screen.getByText("Boxe")).toBeTruthy();
    expect(screen.getByText("Kick")).toBeTruthy();
    expect(screen.getByText("BJJ")).toBeTruthy();
    expect(screen.queryByText("MMA")).toBeNull();
    expect(screen.queryByText("+1")).toBeNull();
  });

  it("prefers a title highlight over a bullet-dump bio", () => {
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
    expect(screen.getByText("Campeã nacional")).toBeTruthy();
    expect(screen.queryByText(/Primeira linha/)).toBeNull();
  });

  it("shows up to three cards in a grid when several are featured", () => {
    const coaches = pickHomeFeatured([
      person("c1", "Ana", { featuredOnHome: true }),
      person("c2", "Bruno", { featuredOnHome: true }),
      person("c3", "Carla", { featuredOnHome: true }),
      person("c4", "Diogo", { featuredOnHome: true }),
    ]);
    render(<HomePeopleSection locale="pt" coaches={coaches} fighters={[]} />);
    expect(screen.getAllByTestId("home-person-card")).toHaveLength(3);
    expect(screen.queryByTestId("home-person-featured")).toBeNull();
    expect(screen.getByText("Ana")).toBeTruthy();
    expect(screen.getByText("Bruno")).toBeTruthy();
    expect(screen.getByText("Carla")).toBeTruthy();
    expect(screen.queryByText("Diogo")).toBeNull();
  });

  it("constrains pair cards to max-w-[360px]", () => {
    const coaches = pickHomeFeatured([
      person("c1", "Ana", { featuredOnHome: true }),
      person("c2", "Bruno", { featuredOnHome: true }),
    ]);
    render(<HomePeopleSection locale="pt" coaches={coaches} fighters={[]} />);
    const cards = screen.getAllByTestId("home-person-card");
    expect(cards).toHaveLength(2);
    for (const card of cards) {
      expect(card.className).toMatch(/max-w-\[360px\]/);
    }
  });

  it("hides the see-all link when the target path is not in the public menu", () => {
    const fighters = pickHomeFeatured([
      person("f1", "Eva", { role: "FIGHTER" }),
    ]);
    render(
      <HomePeopleSection
        locale="pt"
        coaches={[]}
        fighters={fighters}
        publicNavPaths={new Set(["/coaches"])}
      />,
    );
    expect(screen.queryByRole("link", { name: /ver todos/i })).toBeNull();
  });

  it("shows fighters subtitle from copy by default", () => {
    render(
      <HomePeopleSection
        locale="pt"
        coaches={[]}
        fighters={pickHomeFeatured([person("f1", "Eva", { role: "FIGHTER" })])}
      />,
    );
    expect(screen.getByText(/atletas que representam o clube/i)).toBeTruthy();
  });

  it("falls back to the first three when none is featured", () => {
    const fighters = pickHomeFeatured([
      person("f1", "Eva", { role: "FIGHTER" }),
      person("f2", "Fábio", { role: "FIGHTER" }),
      person("f3", "Gina", { role: "FIGHTER" }),
      person("f4", "Hugo", { role: "FIGHTER" }),
    ]);
    render(<HomePeopleSection locale="pt" coaches={[]} fighters={fighters} />);
    expect(screen.getAllByTestId("home-person-card")).toHaveLength(3);
    expect(screen.queryByText("Hugo")).toBeNull();
    expect(screen.getByRole("link", { name: /ver todos/i }).getAttribute("href")).toBe(
      "/lutadores",
    );
  });
});
