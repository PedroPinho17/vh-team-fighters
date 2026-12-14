/** @vitest-environment jsdom */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PersonRoster } from "./person-roster";
import type { PublicPerson } from "@/lib/people-public";

vi.mock("next/image", () => ({
  default: (props: { alt: string; className?: string; src: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={props.alt} className={props.className} src={props.src} />
  ),
}));

afterEach(cleanup);

const person = (id: string, name: string): PublicPerson => ({
  id,
  name,
  bio: `Bio de ${name}`,
  modalities: [{ id: "m1", name: "Boxe", slug: "boxe" }],
});

const copy = {
  modalitiesLabel: "Modalidades",
  moreLabelTemplate: "+{n}",
  readMore: "Ver mais",
  readLess: "Ver menos",
};

describe("PersonRoster", () => {
  it("uses a featured card for one person", () => {
    render(<PersonRoster people={[person("1", "Ana")]} copy={copy} />);
    const roster = screen.getByTestId("person-roster");
    expect(roster.getAttribute("data-layout")).toBe("featured");
    expect(roster.className).toContain("max-w-[880px]");
    expect(screen.getByTestId("person-card-featured")).toBeTruthy();
    expect(screen.getByText("Bio de Ana")).toBeTruthy();
  });

  it("centres a pair of equal cards for two people", () => {
    render(<PersonRoster people={[person("1", "Ana"), person("2", "Bruno")]} copy={copy} />);
    const roster = screen.getByTestId("person-roster");
    expect(roster.getAttribute("data-layout")).toBe("pair");
    expect(roster.className).toContain("max-w-3xl");
    expect(screen.getAllByTestId("person-card")).toHaveLength(2);
  });

  it("uses a responsive grid for three or more", () => {
    render(
      <PersonRoster
        people={[person("1", "Ana"), person("2", "Bruno"), person("3", "Carla")]}
        copy={copy}
      />,
    );
    const roster = screen.getByTestId("person-roster");
    expect(roster.getAttribute("data-layout")).toBe("grid");
    expect(roster.className).toContain("lg:grid-cols-3");
    expect(screen.getAllByTestId("person-card")).toHaveLength(3);
  });

  it("renders large profile cards listing every modality", () => {
    const coach: PublicPerson = {
      ...person("1", "Vítor"),
      modalities: [
        { id: "1", name: "Kickboxing", slug: "kick" },
        { id: "2", name: "Muay Thai", slug: "muay" },
        { id: "3", name: "Boxe", slug: "boxe" },
        { id: "4", name: "MMA", slug: "mma" },
      ],
      titles: ["Fundador"],
    };
    render(
      <PersonRoster
        people={[coach]}
        variant="profile"
        founderId="1"
        copy={{ ...copy, roleBadge: "Coach", roleHeadCoachBadge: "Head coach" }}
      />,
    );
    expect(screen.getByTestId("person-roster").getAttribute("data-layout")).toBe("profile");
    expect(screen.getByTestId("person-card-profile")).toBeTruthy();
    expect(screen.getByTestId("person-card-profile").id).toMatch(/^pessoa-/);
    expect(screen.getByText("Head coach")).toBeTruthy();
    expect(screen.getByText("Kickboxing")).toBeTruthy();
    expect(screen.getByText("MMA")).toBeTruthy();
    expect(screen.getByText("Fundador")).toBeTruthy();
  });

  it("keeps career stats out of the profile card (Percurso is a sibling section)", () => {
    const coach: PublicPerson = {
      ...person("1", "Vítor"),
      yearsExperience: 30,
      rank: "3º Dan",
      foundedYear: 2014,
      championsSinceYear: 2021,
      hasCv: true,
      milestones: [{ id: "m1", year: 2024, title: "Marco", highlight: true }],
    };
    render(
      <PersonRoster
        people={[coach]}
        variant="profile"
        clubName="VH Team Fighters"
        copy={{ ...copy, roleBadge: "Coach" }}
        careerCopy={{
          careerTitle: "Percurso",
          careerSubtitle: "Formação de {name}.",
          downloadCv: "Descarregar CV (PDF)",
          yearsInMartialArts: "anos nas artes marciais",
          foundedClub: "fundou a {club}",
          championsSince: "Desde {year}",
          championsSinceLabel: "a formar campeões nacionais",
          timelineHeading: "Linha do tempo",
          credentialsHeading: "Graduações e certificações",
          rankLabel: "cinto negro / dan",
        }}
      />,
    );
    const card = screen.getByTestId("person-card-profile");
    expect(card.querySelector('[data-testid="coach-career-stats"]')).toBeNull();
    expect(card.textContent).not.toContain("anos nas artes marciais");
    expect(card.textContent).not.toContain("Percurso");
    expect(screen.getByTestId("coach-career")).toBeTruthy();
    expect(screen.getByTestId("coach-career-stats")).toBeTruthy();
  });
});
