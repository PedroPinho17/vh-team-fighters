/** @vitest-environment jsdom */

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CoachCareer, type CoachCareerCopy } from "./coach-career";
import type { PublicPerson } from "@/lib/people-public";
import { t } from "@/lib/i18n";

afterEach(cleanup);

const copyPt = (): CoachCareerCopy => {
  const c = t("pt").coaches;
  return {
    careerTitle: c.careerTitle,
    careerSubtitle: c.careerSubtitle,
    downloadCv: c.downloadCv,
    yearsInMartialArts: c.yearsInMartialArts,
    foundedClub: c.foundedClub,
    championsSince: c.championsSince,
    championsSinceLabel: c.championsSinceLabel,
    timelineHeading: c.timelineHeading,
    credentialsHeading: c.credentialsHeading,
    rankLabel: c.rankLabel,
  };
};

const copyEn = (): CoachCareerCopy => {
  const c = t("en").coaches;
  return {
    careerTitle: c.careerTitle,
    careerSubtitle: c.careerSubtitle,
    downloadCv: c.downloadCv,
    yearsInMartialArts: c.yearsInMartialArts,
    foundedClub: c.foundedClub,
    championsSince: c.championsSince,
    championsSinceLabel: c.championsSinceLabel,
    timelineHeading: c.timelineHeading,
    credentialsHeading: c.credentialsHeading,
    rankLabel: c.rankLabel,
  };
};

const basePerson = (over: Partial<PublicPerson> = {}): PublicPerson => ({
  id: "coach-1",
  name: "Vítor Hugo",
  bio: "Bio",
  ...over,
});

describe("CoachCareer", () => {
  it("hides the section when the coach has no career data", () => {
    const { container } = render(
      <CoachCareer person={basePerson()} copy={copyPt()} clubName="VH Team Fighters" />,
    );
    expect(container.querySelector('[data-testid="coach-career"]')).toBeNull();
  });

  it("shows the CV button only when hasCv is set", () => {
    const { rerender } = render(
      <CoachCareer
        person={basePerson({ yearsExperience: 10 })}
        copy={copyPt()}
        clubName="VH Team Fighters"
      />,
    );
    expect(screen.queryByTestId("coach-career-cv")).toBeNull();

    rerender(
      <CoachCareer
        person={basePerson({ yearsExperience: 10, hasCv: true })}
        copy={copyPt()}
        clubName="VH Team Fighters"
      />,
    );
    const link = screen.getByTestId("coach-career-cv");
    expect(link.getAttribute("href")).toBe("/api/public/people/coach-1/cv");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
    expect(link.textContent).toContain("Descarregar CV (PDF)");
  });

  it("orders the timeline by the manual order (sortOrder), the newest year only breaking ties", () => {
    render(
      <CoachCareer
        person={basePerson({
          milestones: [
            { id: "a", year: 2018, title: "Old", sortOrder: 0 },
            { id: "b", year: 2024, title: "New late", sortOrder: 2 },
            { id: "c", year: 2024, title: "New early", sortOrder: 1, highlight: true },
          ],
        })}
        copy={copyPt()}
      />,
    );
    const items = screen.getByTestId("coach-career-timeline").querySelectorAll("li");
    // The hand-set order wins: the 2018 marco was put first on purpose.
    expect([...items].map((li) => li.textContent)).toEqual([
      expect.stringContaining("Old"),
      expect.stringContaining("New early"),
      expect.stringContaining("New late"),
    ]);
  });

  it("marcos with the same sortOrder keep the newest year first", () => {
    render(
      <CoachCareer
        person={basePerson({
          milestones: [
            { id: "a", year: 2010, title: "Antigo", sortOrder: 0 },
            { id: "b", year: 2024, title: "Recente", sortOrder: 0 },
            { id: "c", year: 2018, title: "Meio", sortOrder: 0 },
          ],
        })}
        copy={copyPt()}
      />,
    );
    const items = screen.getByTestId("coach-career-timeline").querySelectorAll("li");
    expect([...items].map((li) => li.textContent)).toEqual([
      expect.stringContaining("Recente"),
      expect.stringContaining("Meio"),
      expect.stringContaining("Antigo"),
    ]);
  });

  it("hides empty career stat cells and adapts the grid", () => {
    render(
      <CoachCareer
        person={basePerson({
          yearsExperience: 30,
          foundedYear: 2014,
        })}
        copy={copyPt()}
        clubName="VH Team Fighters"
      />,
    );
    const stats = screen.getByTestId("coach-career-stats");
    expect(within(stats).getByTestId("coach-career-stat-years")).toBeTruthy();
    expect(within(stats).getByTestId("coach-career-stat-founded")).toBeTruthy();
    expect(within(stats).queryByTestId("coach-career-stat-rank")).toBeNull();
    expect(within(stats).queryByTestId("coach-career-stat-champions")).toBeNull();
    expect(stats.className).toContain("sm:grid-cols-2");
    expect(within(stats).getByText("30")).toBeTruthy();
    expect(within(stats).getByText("anos nas artes marciais")).toBeTruthy();
    expect(within(stats).getByText("fundou a VH Team Fighters")).toBeTruthy();
  });

  it("applies English locale strings from UI_COPY", () => {
    render(
      <CoachCareer
        person={basePerson({
          yearsExperience: 12,
          rank: "3rd Dan",
          championsSinceYear: 2021,
          credentials: [
            { id: "c1", title: "Black belt", issuer: "FPB", year: 2010, sortOrder: 0 },
          ],
          hasCv: true,
        })}
        copy={copyEn()}
        clubName="VH Team Fighters"
      />,
    );
    expect(screen.getByText("Career path")).toBeTruthy();
    expect(
      screen.getByText("Training, ranks and results of Vítor Hugo as an athlete and coach."),
    ).toBeTruthy();
    expect(screen.getByText("Download CV (PDF)")).toBeTruthy();
    expect(screen.getByText("years in martial arts")).toBeTruthy();
    expect(screen.getByText("black belt / dan")).toBeTruthy();
    expect(screen.getByText("Since 2021")).toBeTruthy();
    expect(screen.getByText("forming national champions")).toBeTruthy();
    expect(screen.queryByText("Timeline")).toBeNull();
    expect(screen.getByText("Ranks and certifications")).toBeTruthy();
    expect(screen.getByText("FPB · 2010")).toBeTruthy();
  });

  it("omits missing issuer/year parts on credentials", () => {
    render(
      <CoachCareer
        person={basePerson({
          credentials: [
            { id: "c1", title: "Only title", sortOrder: 0 },
            { id: "c2", title: "With year", year: 2015, sortOrder: 1 },
            { id: "c3", title: "With issuer", issuer: "FPKK", sortOrder: 2 },
          ],
        })}
        copy={copyPt()}
      />,
    );
    expect(screen.getByTestId("coach-career-credential-c1").textContent).toContain("Only title");
    expect(screen.getByTestId("coach-career-credential-c1").textContent).not.toContain("·");
    expect(screen.getByTestId("coach-career-credential-c2").textContent).toContain("2015");
    expect(screen.getByTestId("coach-career-credential-c2").textContent).not.toContain("·");
    expect(screen.getByTestId("coach-career-credential-c3").textContent).toContain("FPKK");
  });
});
