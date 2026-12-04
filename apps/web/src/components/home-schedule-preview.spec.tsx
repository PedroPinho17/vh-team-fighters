import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HomeSchedulePreview } from "./home-schedule-preview";
import type { ScheduleSlot } from "@/lib/schedule-week";

const slots: ScheduleSlot[] = [
  { id: "1", day: "MONDAY", startTime: "18:00", endTime: "19:00", modality: "Boxe" },
  { id: "2", day: "WEDNESDAY", startTime: "19:00", endTime: "20:00", modality: "Kickboxing" },
];

function render(today: "MONDAY" | "WEDNESDAY") {
  return renderToStaticMarkup(
    <HomeSchedulePreview
      slots={slots}
      today={today}
      locale="pt"
      title="Horários"
      empty="Sem horários"
      filterAll="Todas"
      todayLabel="Hoje"
      fullLink="Ver tudo"
      dayLabel="Dia"
      timeLabel="Hora"
      modalityLabel="Modalidade"
      levelLabel="Nível"
    />,
  );
}

describe("HomeSchedulePreview", () => {
  it("opens the accordion on the `today` prop", () => {
    const monday = render("MONDAY");
    // Only the open day lists its slots in the mobile accordion.
    const mobile = monday.slice(0, monday.indexOf("<table"));
    expect(mobile).toContain("18:00 – 19:00");
    expect(mobile).not.toContain("19:00 – 20:00");

    const wednesday = render("WEDNESDAY");
    const mobileWed = wednesday.slice(0, wednesday.indexOf("<table"));
    expect(mobileWed).toContain("19:00 – 20:00");
    expect(mobileWed).not.toContain("18:00 – 19:00");
  });

  it("highlights the `today` row and badges only that day", () => {
    const html = render("WEDNESDAY");
    expect(html.match(/>Hoje</g)).toHaveLength(2); // mobile card + desktop row
    expect(html).toContain("bg-accent/10");
  });

  it("exposes the filter state with aria-pressed", () => {
    const html = render("MONDAY");
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html.match(/aria-pressed="false"/g)).toHaveLength(2);
    const all = html.split("<button").find((b) => b.includes(">Todas<")) ?? "";
    expect(all).toContain('aria-pressed="true"');
  });
});
