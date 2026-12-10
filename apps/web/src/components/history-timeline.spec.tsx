import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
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
  {
    id: "m4",
    year: 2021,
    title: "Títulos nacionais",
    body: "Mais medalhas.",
  },
];

describe("HistoryTimeline", () => {
  it("keeps all milestones open with a left rail and year anchors", () => {
    const html = renderToStaticMarkup(
      <HistoryTimeline locale="pt" heading="Linha temporal" milestones={milestones} />,
    );
    expect(html).toContain('data-testid="history-timeline"');
    expect(html).toContain('id="y2014"');
    expect(html).toContain('href="#y2014"');
    expect(html).toContain('href="#y2021"');
    expect(html).toContain("O clube nasce em Lobão.");
    expect(html).toContain("Primeiros títulos.");
    expect(html).not.toContain("aria-expanded");
    expect(html).not.toContain("md:col-start-2");
    expect(html).not.toContain("Expandir tudo");
  });

  it("groups same-year milestones side by side and uses brand cover without photo", () => {
    const html = renderToStaticMarkup(
      <HistoryTimeline
        locale="pt"
        heading="Linha temporal"
        milestones={milestones}
        clubName="VH Team Fighters"
      />,
    );
    expect(html).toContain("md:grid-cols-2");
    expect(html).toContain('data-testid="history-milestone-image-m1"');
    expect(html).toContain('data-testid="brand-cover"');
    expect(html).toContain("Títulos nacionais");
  });

  it("returns null when there are no milestones", () => {
    const html = renderToStaticMarkup(
      <HistoryTimeline locale="pt" heading="Linha temporal" milestones={[]} />,
    );
    expect(html).toBe("");
  });
});
