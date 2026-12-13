import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { t } from "@/lib/i18n";
import { WeeklySchedule } from "./weekly-schedule";
import type { ScheduleException, ScheduleSlot, WeekDayColumn } from "@/lib/schedule-week";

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
    modality: "Boxing",
    modalities: [{ id: "m1", name: "Boxing", slug: "boxe" }],
    level: "All levels",
  },
  {
    id: "2",
    day: "WEDNESDAY",
    startTime: "19:00",
    endTime: "20:00",
    modality: "Kickboxing",
    modalities: [{ id: "m2", name: "Kickboxing", slug: "kickboxing" }],
    level: "All levels",
  },
];

const copy = {
  todayLabel: "Today",
  filterAll: "All",
  closed: "Closed",
  specialHours: "Special hours",
  noClasses: "No classes on this day.",
  upcomingNotice: "Coming up: {title} ({date})",
  dayPickerLabel: "Day of the week",
  weekdays: t("en").weekdays,
};

function render(opts?: {
  exceptions?: ScheduleException[];
  todayYmd?: string;
  todayWeekday?: "MONDAY" | "WEDNESDAY";
  extraSlots?: ScheduleSlot[];
}) {
  return renderToStaticMarkup(
    <WeeklySchedule
      slots={[...slots, ...(opts?.extraSlots ?? [])]}
      exceptions={opts?.exceptions ?? []}
      week={week}
      todayYmd={opts?.todayYmd ?? "2026-04-20"}
      todayWeekday={opts?.todayWeekday ?? "MONDAY"}
      locale="en"
      copy={copy}
    />,
  );
}

describe("WeeklySchedule", () => {
  it("renders a desktop hours×days table with Today badge", () => {
    const html = render();
    expect(html).toContain("<table");
    expect(html).toContain("lg:block");
    expect(html).toContain("overflow-x-auto");
    expect(html).toContain("bg-accent-soft");
    expect(html).toContain("border-l-accent");
    expect(html.match(/>Today</g)?.length).toBeGreaterThanOrEqual(1);
    expect(html).toContain("Boxing");
    expect(html).toContain("Kickboxing");
    expect(html).toContain("18:00");
    expect(html).toContain("19:00");
  });

  it("renders mobile day picker tabs defaulting to today", () => {
    const html = render({ todayYmd: "2026-04-22", todayWeekday: "WEDNESDAY" });
    expect(html).toContain('role="tablist"');
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain("lg:hidden");
  });

  it("shows localized modality filter chips by id", () => {
    const html = render();
    expect(html).toContain(">All<");
    expect(html).toContain(">Boxing<");
    expect(html).toContain(">Kickboxing<");
    expect(html.match(/aria-pressed=/g)?.length).toBeGreaterThanOrEqual(3);
  });

  it("hides uniform All levels labels", () => {
    const html = render();
    expect(html).not.toContain("All levels");
  });

  it("shows level when slots differ", () => {
    const html = render({
      extraSlots: [
        {
          id: "3",
          day: "FRIDAY",
          startTime: "10:00",
          endTime: "11:00",
          modality: "Boxing",
          modalities: [{ id: "m1", name: "Boxing", slug: "boxe" }],
          level: "Advanced",
        },
      ],
    });
    expect(html).toContain("Advanced");
  });

  it("renders CLOSED exception instead of classes", () => {
    const html = render({
      exceptions: [
        {
          id: "e1",
          startDate: "2026-04-20",
          endDate: "2026-04-20",
          kind: "CLOSED",
          title: "Holiday — 25 April",
        },
      ],
    });
    expect(html).toContain("Closed");
    expect(html).toContain("Holiday — 25 April");
  });

  it("renders SPECIAL_HOURS with time range", () => {
    const html = render({
      exceptions: [
        {
          id: "e2",
          startDate: "2026-04-22",
          endDate: "2026-04-22",
          kind: "SPECIAL_HOURS",
          title: "Christmas Eve",
          specialStartTime: "10:00",
          specialEndTime: "14:00",
        },
      ],
      todayYmd: "2026-04-22",
      todayWeekday: "WEDNESDAY",
    });
    expect(html).toContain("Special hours");
    expect(html).toContain("10:00–14:00");
    expect(html).toContain("Christmas Eve");
  });

  it("shows upcoming notice outside the current week", () => {
    const html = render({
      exceptions: [
        {
          id: "e3",
          startDate: "2026-05-01",
          endDate: "2026-05-01",
          kind: "CLOSED",
          title: "Labour Day",
        },
      ],
    });
    expect(html).toContain("Coming up: Labour Day");
  });

  it("omits Sunday column when there is no Sunday class or exception", () => {
    const html = render();
    // Sunday label in en is "Sunday"
    const sundayHeaders = html.match(/>Sunday</g) ?? [];
    expect(sundayHeaders.length).toBe(0);
  });
});
