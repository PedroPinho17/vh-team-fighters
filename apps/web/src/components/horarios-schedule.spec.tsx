// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { t } from "@/lib/i18n";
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
  until: "até",
  weekdays: t("pt").weekdays,
};

const baseProps = {
  locale: "pt" as const,
  slots,
  exceptions: [],
  week,
  todayYmd: "2026-01-05",
  todayWeekday: "MONDAY" as const,
  nowIso: "2026-01-05T09:00:00.000Z",
  weeklyCopy,
  modalityBlocks: [
    { id: "m1", name: "Boxe", slug: "boxe", slots: [slots[0]] },
    { id: "m2", name: "Kickboxing", slug: "kickboxing", slots: [slots[1]] },
  ],
};

describe("HorariosSchedule", () => {
  it("shows the next-training banner with try-today CTA", () => {
    render(<HorariosSchedule {...baseProps} address="Rua Principal 104" />);
    const banner = screen.getByTestId("next-training-banner");
    expect(banner.textContent).toMatch(/Próximo treino/);
    expect(banner.textContent).toMatch(/18:30–20:00/);
    expect(screen.getByRole("link", { name: /Experimentar hoje/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Como chegar/i })).toBeTruthy();
  });

  it("toggles between week and by-modality views", () => {
    render(<HorariosSchedule {...baseProps} />);
    expect(screen.queryByTestId("modality-summary")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Por modalidade" }));
    expect(screen.getByTestId("modality-summary")).toBeTruthy();
    expect(screen.getByText("Boxe")).toBeTruthy();
    expect(screen.getAllByText("Aula grátis").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Semana" }));
    expect(screen.queryByTestId("modality-summary")).toBeNull();
  });

  it("renders fitness cards and gym hours when provided", () => {
    render(
      <HorariosSchedule
        {...baseProps}
        fitnessModalities={[{ id: "f1", name: "Musculação" }]}
        openingHours={[
          { day: "MONDAY", open: "18:30", close: "20:00" },
          { day: "SUNDAY", closed: true },
        ]}
      />,
    );
    expect(screen.getByText("Fitness")).toBeTruthy();
    expect(screen.getByText("Musculação")).toBeTruthy();
    expect(screen.getByText("Horário do ginásio")).toBeTruthy();
    expect(screen.getByText("Encerrado")).toBeTruthy();
    expect(screen.getByTestId("horarios-cta")).toBeTruthy();
  });
});
