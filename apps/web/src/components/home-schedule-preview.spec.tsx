import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { t } from "@/lib/i18n";
import { HomeSchedulePreview } from "./home-schedule-preview";
import type { ScheduleSlot, WeekDayColumn } from "@/lib/schedule-week";

const week: WeekDayColumn[] = [
  { day: "MONDAY", ymd: "2026-04-20" },
  { day: "TUESDAY", ymd: "2026-04-21" },
  { day: "WEDNESDAY", ymd: "2026-04-22" },
  { day: "THURSDAY", ymd: "2026-04-23" },
  { day: "FRIDAY", ymd: "2026-04-24" },
  { day: "SATURDAY", ymd: "2026-04-25" },
  { day: "SUNDAY", ymd: "2026-04-26" },
];

const slots: ScheduleSlot[] = [
  {
    id: "1",
    day: "MONDAY",
    startTime: "18:00",
    endTime: "19:00",
    modality: "Boxe",
    modalities: [{ id: "m1", name: "Boxing", slug: "boxe" }],
  },
  {
    id: "2",
    day: "WEDNESDAY",
    startTime: "19:00",
    endTime: "20:00",
    modality: "Kickboxing",
    modalities: [{ id: "m2", name: "Kickboxing", slug: "kickboxing" }],
  },
];

const copy = {
  todayLabel: "Hoje",
  filterAll: "Todas",
  closed: "Encerrado",
  specialHours: "Horário especial",
  noClasses: "Sem aulas neste dia.",
  upcomingNotice: "Em breve: {title} ({date})",
  dayPickerLabel: "Dia da semana",
  weekdays: t("pt").weekdays,
};

describe("HomeSchedulePreview", () => {
  it("renders title, full link and weekly schedule", () => {
    const html = renderToStaticMarkup(
      <HomeSchedulePreview
        slots={slots}
        exceptions={[]}
        week={week}
        todayYmd="2026-04-20"
        todayWeekday="MONDAY"
        locale="pt"
        title="Horários desta semana"
        empty="Sem horários"
        fullLink="Ver horário completo"
        copy={copy}
      />,
    );
    expect(html).toContain("Horários desta semana");
    expect(html).toContain("Ver horário completo");
    expect(html).toContain("Boxing");
    expect(html).toContain("Hoje");
  });

  it("shows empty state when there are no slots or exceptions", () => {
    const html = renderToStaticMarkup(
      <HomeSchedulePreview
        slots={[]}
        exceptions={[]}
        week={week}
        todayYmd="2026-04-20"
        todayWeekday="MONDAY"
        locale="pt"
        title="Horários"
        empty="Sem horários"
        fullLink="Ver tudo"
        copy={copy}
      />,
    );
    expect(html).toContain("Sem horários");
    expect(html).not.toContain("role=\"tablist\"");
  });
});
