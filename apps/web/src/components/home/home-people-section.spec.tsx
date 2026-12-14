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

  it("coaches show at most 3 modalities, never the full list nor +N", () => {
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
    expect(screen.getByTestId("home-person-modalities").textContent).toBe("Boxe · Kick · BJJ");
    expect(screen.queryByText(/MMA/)).toBeNull();
    expect(screen.queryByText(/\+1/)).toBeNull();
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
    expect(screen.getByTestId("home-person-snippet").getAttribute("data-kind")).toBe("title");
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

  it("has one button per team page: coaches and fighters", () => {
    render(
      <HomePeopleSection
        locale="pt"
        coaches={pickHomeFeatured([person("c1", "Ana")])}
        fighters={[]}
      />,
    );
    const coaches = screen.getByTestId("home-people-see-coaches");
    expect(coaches.getAttribute("href")).toBe("/coaches");
    expect(coaches.textContent).toContain("Ver treinadores");
    const fighters = screen.getByTestId("home-people-see-fighters");
    expect(fighters.getAttribute("href")).toBe("/lutadores");
    expect(fighters.textContent).toContain("Ver lutadores");
  });

  it("shows only the button of the team page that is in the menu", () => {
    render(
      <HomePeopleSection
        locale="pt"
        coaches={[]}
        fighters={pickHomeFeatured([person("f1", "Eva", { role: "FIGHTER" })])}
        publicNavPaths={new Set(["/lutadores"])}
      />,
    );
    expect(screen.getByTestId("home-people-see-fighters").getAttribute("href")).toBe("/lutadores");
    expect(screen.queryByTestId("home-people-see-coaches")).toBeNull();
  });

  const many = (n: number, role = "FIGHTER") =>
    Array.from({ length: n }, (_, i) => person(`p${i}`, `Pessoa ${i}`, { role, featuredOnHome: true }));

  it("up to 4 people: no arrows and no dots", () => {
    render(<HomePeopleSection locale="pt" coaches={[]} fighters={many(4)} />);
    expect(screen.getByRole("region", { name: "Equipa" }).getAttribute("tabindex")).toBe("0");
    expect(screen.getAllByTestId("home-person-card")).toHaveLength(4);
    expect(screen.queryByRole("button", { name: "Seguinte" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Anterior" })).toBeNull();
    expect(screen.queryByTestId("home-people-dots")).toBeNull();
  });

  it("more than 4 people: next arrow and one dot per page, no previous arrow at the start", () => {
    render(<HomePeopleSection locale="pt" coaches={many(2, "COACH")} fighters={many(4)} />);
    expect(screen.getAllByTestId("home-person-card")).toHaveLength(6);
    expect(screen.getByRole("button", { name: "Seguinte" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Anterior" })).toBeNull();
    const dots = screen.getByTestId("home-people-dots").querySelectorAll("button");
    expect(dots).toHaveLength(2);
    expect(dots[0].getAttribute("aria-current")).toBe("true");
    expect(dots[0].getAttribute("aria-label")).toBe("Página 1 de 2");
  });

  it("12 featured people all render in the carousel, 3 pages of 4, none cut off", () => {
    render(<HomePeopleSection locale="pt" coaches={many(5, "COACH")} fighters={many(7)} />);
    expect(screen.getAllByTestId("home-person-card")).toHaveLength(12);
    const dots = screen.getByTestId("home-people-dots").querySelectorAll("button");
    expect(dots).toHaveLength(3);
    expect(dots[2].getAttribute("aria-label")).toBe("Página 3 de 3");
    expect(screen.getByRole("button", { name: "Seguinte" })).toBeTruthy();
  });

  it("athletes show only the principal modality and their weight", () => {
    render(
      <HomePeopleSection
        locale="pt"
        coaches={[]}
        fighters={[
          person("f1", "Eva", {
            role: "FIGHTER",
            weightKg: 65,
            modalities: [
              { id: "1", name: "Muay Thai", slug: "muay-thai" },
              { id: "2", name: "Boxe", slug: "boxe" },
            ],
          }),
        ]}
      />,
    );
    expect(screen.getByTestId("home-person-modalities").textContent).toBe("Muay Thai");
    expect(screen.getByTestId("home-person-weight").textContent).toBe("65 kg");
  });

  it("highlight: first title with trophy, founder year with star, otherwise first bio sentence", () => {
    render(
      <HomePeopleSection
        locale="pt"
        coaches={[
          person("c1", "Vítor Hugo", { bio: "Treina desde 1990. Fundou o clube." }),
          person("c2", "Rui", { titles: ["Campeão mundial", "Campeão europeu"] }),
          person("c3", "Ana", { bio: "Treinadora de boxe. Também dá aulas de kick." }),
        ]}
        fighters={[]}
        founderId="c1"
        foundedYear={2014}
      />,
    );
    const lines = screen.getAllByTestId("home-person-snippet");
    expect(lines.map((el) => el.textContent)).toEqual([
      "Fundador do clube em 2014",
      "Campeão mundial",
      "Treinadora de boxe.",
    ]);
    expect(lines.map((el) => el.getAttribute("data-kind"))).toEqual(["founder", "title", "bio"]);
  });

  it("coach cards use the darker red border; the see-all button has a mobile copy", () => {
    render(
      <HomePeopleSection
        locale="pt"
        coaches={[person("c1", "Ana")]}
        fighters={[person("f1", "Eva", { role: "FIGHTER" })]}
      />,
    );
    const [coach, athlete] = screen.getAllByTestId("home-person-card");
    expect(coach.className).toContain("border-[#4A2328]");
    expect(athlete.className).not.toContain("border-[#4A2328]");
    expect(screen.getByTestId("home-people-see-coaches-mobile").getAttribute("href")).toBe("/coaches");
    expect(screen.getByTestId("home-people-see-fighters-mobile").getAttribute("href")).toBe("/lutadores");
  });
});
