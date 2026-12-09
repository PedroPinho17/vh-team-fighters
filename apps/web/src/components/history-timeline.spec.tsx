/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { HistoryTimeline, type HistoryTimelineMilestone } from "./history-timeline";

const milestones: HistoryTimelineMilestone[] = [
  {
    id: "m1",
    year: 2014,
    title: "Fundação",
    body: "O clube nasce em Lobão.",
    imageUrl: "https://cdn.example/2014.jpg",
  },
  {
    id: "m2",
    year: 2015,
    title: "Primeiro campeonato",
    body: "Primeiros títulos.",
  },
  {
    id: "m3",
    year: 2021,
    title: "Novo ginásio",
    body: "Espaço renovado.",
    imageUrl: "https://cdn.example/2021.jpg",
  },
];

afterEach(() => cleanup());

describe("HistoryTimeline", () => {
  it("assigns alternating left/right sides for desktop zigzag layout", () => {
    const { container } = render(
      <HistoryTimeline locale="pt" heading="Linha temporal" milestones={milestones} />,
    );
    const items = [...container.querySelectorAll("li[data-side]")];
    expect(items.map((el) => el.getAttribute("data-side"))).toEqual([
      "left",
      "right",
      "left",
    ]);
    expect(screen.getByTestId("history-milestone-m1").className).toContain("md:col-start-1");
    expect(screen.getByTestId("history-milestone-m2").className).toContain("md:col-start-2");
  });

  it("keeps milestones collapsed by default and expands on click", () => {
    render(<HistoryTimeline locale="pt" heading="Linha temporal" milestones={milestones} />);
    const card = screen.getByTestId("history-milestone-m1");
    const toggle = within(card).getByRole("button");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(within(card).queryByText("O clube nasce em Lobão.")).toBeNull();
    expect(within(card).queryByTestId("history-milestone-image-m1")).toBeNull();

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(toggle.getAttribute("aria-controls")).toBeTruthy();
    expect(within(card).getByText("O clube nasce em Lobão.")).toBeTruthy();
    expect(within(card).getByTestId("history-milestone-image-m1")).toBeTruthy();
  });

  it("shows a localized photo indicator when a milestone has an image", () => {
    render(<HistoryTimeline locale="en" heading="Timeline" milestones={milestones} />);
    expect(within(screen.getByTestId("history-milestone-m1")).getByText("Has photo")).toBeTruthy();
    expect(within(screen.getByTestId("history-milestone-m2")).queryByText("Has photo")).toBeNull();
  });

  it("expands and collapses all milestones from the header control", () => {
    render(<HistoryTimeline locale="pt" heading="Linha temporal" milestones={milestones} />);
    const allBtn = screen.getByTestId("history-timeline-toggle-all");
    expect(allBtn.textContent).toContain("Expandir tudo");

    fireEvent.click(allBtn);
    expect(allBtn.textContent).toContain("Recolher tudo");
    for (const id of ["m1", "m2", "m3"]) {
      expect(
        within(screen.getByTestId(`history-milestone-${id}`))
          .getByRole("button")
          .getAttribute("aria-expanded"),
      ).toBe("true");
    }

    fireEvent.click(allBtn);
    expect(allBtn.textContent).toContain("Expandir tudo");
    for (const id of ["m1", "m2", "m3"]) {
      expect(
        within(screen.getByTestId(`history-milestone-${id}`))
          .getByRole("button")
          .getAttribute("aria-expanded"),
      ).toBe("false");
    }
  });

  it("returns null when there are no milestones", () => {
    const { container } = render(
      <HistoryTimeline locale="pt" heading="Linha temporal" milestones={[]} />,
    );
    expect(container.querySelector("[data-testid=history-timeline]")).toBeNull();
  });
});
