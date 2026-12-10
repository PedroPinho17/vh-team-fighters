// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HorariosSchedule } from "./horarios-schedule";
import type { ScheduleSlot, WeekDayColumn } from "@/lib/schedule-week";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    className,
  }: {
    href: string;
    children: React.ReactNode;
    className?: string;
  }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

afterEach(cleanup);

const week: WeekDayColumn[] = [
  { day: "MONDAY", ymd: "2026-01-05" },
  { day: "TUESDAY", ymd: "2026-01-06" },
  { day: "WEDNESDAY", ymd: "2026-01-07" },
  { day: "THURSDAY", ymd: "2026-01-08" },
  { day: "FRIDAY", ymd: "2026-01-09" },
  { day: "SATURDAY", ymd: "2026-01-10" },
  { day: "SUNDAY", ymd: "2026-01-11" },
];

const slots: ScheduleSlot[] = [
  {
    id: "1",
    day: "MONDAY",
    startTime: "18:30",
    endTime: "20:00",
    modality: "Boxe",
    modalities: [{ id: "m1", name: "Boxe", slug: "boxe" }],
  },
  {
    id: "2",
    day: "WEDNESDAY",
    startTime: "18:30",
    endTime: "20:00",
    modality: "Kickboxing",
    modalities: [{ id: "m2", name: "Kickboxing", slug: "kickboxing" }],
  },
];

const weeklyCopy = {
  todayLabel: "Hoje",
  filterAll: "Todas",
  closed: "Encerrado",
  specialHours: "Horário especial",
  noClasses: "Sem aulas neste dia.",
  upcomingNotice: "Em breve: {title} ({date})",
  dayPickerLabel: "Dia da semana",
};

describe("HorariosSchedule", () => {
  it("shows the next-training banner and compact modality summary", () => {
    render(
      <HorariosSchedule
        locale="pt"
        slots={slots}
        exceptions={[]}
        week={week}
        todayYmd="2026-01-05"
        todayWeekday="MONDAY"
        nowIso="2026-01-05T09:00:00.000Z"
        weeklyCopy={weeklyCopy}
        modalityBlocks={[
          { id: "m1", name: "Boxe", slug: "boxe", slots: [slots[0]] },
          { id: "m2", name: "Kickboxing", slug: "kickboxing", slots: [slots[1]] },
        ]}
      />,
    );

    expect(screen.getByTestId("next-training-banner").textContent).toMatch(/Próximo treino/);
    expect(screen.getByTestId("next-training-banner").textContent).toMatch(/18:30–20:00/);
    expect(screen.getByTestId("modality-summary")).toBeTruthy();
    expect(screen.getAllByTestId("modality-summary-card")).toHaveLength(2);
    expect(screen.getByText(/Seg · 18:30–20:00/)).toBeTruthy();
  });

  it("syncs modality card clicks with the weekly filter", () => {
    render(
      <HorariosSchedule
        locale="pt"
        slots={slots}
        exceptions={[]}
        week={week}
        todayYmd="2026-01-05"
        todayWeekday="MONDAY"
        nowIso="2026-01-05T09:00:00.000Z"
        weeklyCopy={weeklyCopy}
        modalityBlocks={[
          { id: "m1", name: "Boxe", slug: "boxe", slots: [slots[0]] },
          { id: "m2", name: "Kickboxing", slug: "kickboxing", slots: [slots[1]] },
        ]}
      />,
    );

    const cards = screen.getAllByTestId("modality-summary-card");
    fireEvent.click(cards[0]);
    expect(cards[0].getAttribute("aria-pressed")).toBe("true");
    const filterButtons = screen.getAllByRole("button", { pressed: true });
    expect(filterButtons.some((b) => b.textContent === "Boxe")).toBe(true);

    fireEvent.click(cards[0]);
    expect(cards[0].getAttribute("aria-pressed")).toBe("false");
  });

  it("handles an empty next-training state gracefully", () => {
    render(
      <HorariosSchedule
        locale="pt"
        slots={[]}
        exceptions={[
          {
            id: "e1",
            startDate: "2026-01-05",
            endDate: "2026-01-11",
            kind: "CLOSED",
            title: "Férias",
          },
        ]}
        week={week}
        todayYmd="2026-01-05"
        todayWeekday="MONDAY"
        nowIso="2026-01-05T09:00:00.000Z"
        weeklyCopy={weeklyCopy}
        modalityBlocks={[]}
      />,
    );
    expect(screen.getByTestId("next-training-banner").textContent).toMatch(
      /Sem treinos agendados/,
    );
  });
});
