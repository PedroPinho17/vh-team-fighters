import { afterEach, describe, expect, it } from "vitest";
import {
  addDaysYmd,
  exceptionForDate,
  filterSlotsByModalityId,
  groupSlotsByDay,
  isSlotToday,
  lisbonTimeParts,
  lisbonTodayYmd,
  nextTrainingSlot,
  nextUpcomingTraining,
  relativeDayLabel,
  SCHEDULE_TIMEZONE,
  scheduleExceptionQueryRange,
  shouldShowLevelBadges,
  todayWeekDay,
  uniqueModalities,
  upcomingExceptionNotice,
  visibleWeekDays,
  weekColumnsForYmd,
  withLocalizedSlotModalities,
  type ScheduleException,
  type ScheduleSlot,
} from "./schedule-week";

function slot(id: string, day: string, startTime: string, modality = "Kickboxing"): ScheduleSlot {
  const [h, m] = startTime.split(":").map(Number);
  const end = `${String((h + 1) % 24).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  return { id, day, startTime, endTime: end, modality };
}

const slots: ScheduleSlot[] = [
  slot("mon-1", "MONDAY", "18:00"),
  slot("mon-2", "MONDAY", "19:30", "Boxe"),
  slot("wed-1", "WEDNESDAY", "10:00"),
];

// 2026 reference dates (all instants are UTC, as a server would see them):
//   Mon 2026-01-05 (winter, WET = UTC+0)      Mon 2026-07-06 (summer, WEST = UTC+1)
//   DST starts Sun 2026-03-29 01:00 UTC       DST ends   Sun 2026-10-25 01:00 UTC

describe("schedule-week grouping", () => {
  it("groups by day order and lists modalities", () => {
    const groups = groupSlotsByDay(slots);
    expect(groups.map((g) => g.day)).toEqual(["MONDAY", "WEDNESDAY"]);
    expect(groups[0].items.map((i) => i.startTime)).toEqual(["18:00", "19:30"]);
    expect(uniqueModalities(slots)).toEqual(["Boxe", "Kickboxing"]);
  });

  it("sorts a shuffled week by day then time", () => {
    const shuffled = [slot("c", "SUNDAY", "09:00"), slot("b", "MONDAY", "20:00"), slot("a", "MONDAY", "08:00")];
    expect(groupSlotsByDay(shuffled).flatMap((g) => g.items.map((i) => i.id))).toEqual(["a", "b", "c"]);
  });
});

describe("Europe/Lisbon wall clock", () => {
  it("names the timezone", () => {
    expect(SCHEDULE_TIMEZONE).toBe("Europe/Lisbon");
  });

  it("lisbonTodayYmd follows the Lisbon calendar date", () => {
    expect(lisbonTodayYmd(new Date("2026-01-05T09:05:00Z"))).toBe("2026-01-05");
    // 23:30 UTC Monday in summer = Tuesday 00:30 in Lisbon.
    expect(lisbonTodayYmd(new Date("2026-07-06T23:30:00Z"))).toBe("2026-07-07");
  });

  it("winter (WET): Lisbon equals UTC", () => {
    expect(lisbonTimeParts(new Date("2026-01-05T09:05:00Z"))).toEqual({
      weekday: "MONDAY",
      hour: 9,
      minute: 5,
    });
    expect(lisbonTimeParts(new Date("2026-01-05T23:30:00Z"))).toEqual({
      weekday: "MONDAY",
      hour: 23,
      minute: 30,
    });
  });

  it("summer (WEST): Lisbon is UTC+1, so late UTC evening is already the next Lisbon day", () => {
    expect(lisbonTimeParts(new Date("2026-07-06T22:30:00Z"))).toEqual({
      weekday: "MONDAY",
      hour: 23,
      minute: 30,
    });
    // 23:30 UTC Monday = 00:30 Tuesday in Lisbon.
    expect(lisbonTimeParts(new Date("2026-07-06T23:30:00Z"))).toEqual({
      weekday: "TUESDAY",
      hour: 0,
      minute: 30,
    });
    expect(todayWeekDay(new Date("2026-07-06T23:30:00Z"))).toBe("TUESDAY");
  });

  it("midnight is hour 0, never 24", () => {
    expect(lisbonTimeParts(new Date("2026-01-06T00:00:00Z"))).toEqual({
      weekday: "TUESDAY",
      hour: 0,
      minute: 0,
    });
  });

  it("spring-forward boundary (Sun 2026-03-29): 00:59 WET jumps to 02:00 WEST", () => {
    expect(lisbonTimeParts(new Date("2026-03-29T00:59:00Z"))).toEqual({
      weekday: "SUNDAY",
      hour: 0,
      minute: 59,
    });
    expect(lisbonTimeParts(new Date("2026-03-29T01:00:00Z"))).toEqual({
      weekday: "SUNDAY",
      hour: 2,
      minute: 0,
    });
    // Saturday 23:30 UTC the evening before is still winter time and still Saturday.
    expect(lisbonTimeParts(new Date("2026-03-28T23:30:00Z"))).toEqual({
      weekday: "SATURDAY",
      hour: 23,
      minute: 30,
    });
  });

  it("fall-back boundary (Sun 2026-10-25): 01:59 WEST repeats as 01:00 WET", () => {
    expect(lisbonTimeParts(new Date("2026-10-25T00:59:00Z"))).toEqual({
      weekday: "SUNDAY",
      hour: 1,
      minute: 59,
    });
    expect(lisbonTimeParts(new Date("2026-10-25T01:00:00Z"))).toEqual({
      weekday: "SUNDAY",
      hour: 1,
      minute: 0,
    });
    // Saturday 23:30 UTC: still summer time, so already Sunday 00:30 in Lisbon.
    expect(lisbonTimeParts(new Date("2026-10-24T23:30:00Z"))).toEqual({
      weekday: "SUNDAY",
      hour: 0,
      minute: 30,
    });
  });

  describe("independent of the process timezone", () => {
    const original = process.env.TZ;
    afterEach(() => {
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    });

    it.each(["UTC", "America/Los_Angeles", "Pacific/Auckland", "Asia/Tokyo"])(
      "gives the same Lisbon result with TZ=%s",
      (tz) => {
        process.env.TZ = tz;
        // 23:30 UTC Monday in summer is Tuesday 00:30 in Lisbon, whatever the host clock says.
        const instant = new Date("2026-07-06T23:30:00Z");
        expect(todayWeekDay(instant)).toBe("TUESDAY");
        expect(lisbonTimeParts(instant)).toEqual({ weekday: "TUESDAY", hour: 0, minute: 30 });
      },
    );
  });
});

describe("nextTrainingSlot", () => {
  it("picks the first slot still to come today", () => {
    const mondayMorning = new Date("2026-01-05T09:00:00Z");
    expect(todayWeekDay(mondayMorning)).toBe("MONDAY");
    expect(nextTrainingSlot(slots, mondayMorning)?.id).toBe("mon-1");

    const mondayBetween = new Date("2026-01-05T18:30:00Z");
    expect(nextTrainingSlot(slots, mondayBetween)?.id).toBe("mon-2");
  });

  it("counts a slot starting this very minute as still to come", () => {
    expect(nextTrainingSlot(slots, new Date("2026-01-05T18:00:00Z"))?.id).toBe("mon-1");
    expect(nextTrainingSlot(slots, new Date("2026-01-05T18:01:00Z"))?.id).toBe("mon-2");
  });

  it("uses the Lisbon clock in summer: 17:30 UTC is already 18:30 in Lisbon", () => {
    // Monday 17:30 UTC = 18:30 WEST → 18:00 slot has started, the 19:30 one is next.
    expect(nextTrainingSlot(slots, new Date("2026-07-06T17:30:00Z"))?.id).toBe("mon-2");
    // 16:30 UTC = 17:30 WEST → the 18:00 slot is next.
    expect(nextTrainingSlot(slots, new Date("2026-07-06T16:30:00Z"))?.id).toBe("mon-1");
  });

  it("23:30 local Lisbon on Monday skips to the next training day", () => {
    // Winter: 23:30 UTC. Summer: 22:30 UTC.
    expect(nextTrainingSlot(slots, new Date("2026-01-05T23:30:00Z"))?.id).toBe("wed-1");
    expect(nextTrainingSlot(slots, new Date("2026-07-06T22:30:00Z"))?.id).toBe("wed-1");
  });

  it("a late-night training still counts at 23:30 local", () => {
    const late = [...slots, slot("mon-3", "MONDAY", "23:45")];
    expect(nextTrainingSlot(late, new Date("2026-01-05T23:30:00Z"))?.id).toBe("mon-3");
    expect(nextTrainingSlot(late, new Date("2026-07-06T22:30:00Z"))?.id).toBe("mon-3");
  });

  it("finds a slot later in the week, not only today or tomorrow", () => {
    const tuesday = new Date("2026-01-06T09:00:00Z");
    const next = nextTrainingSlot(slots, tuesday);
    expect(next?.id).toBe("wed-1");
    const fridayOnly = [slot("fri-1", "FRIDAY", "18:00")];
    expect(nextTrainingSlot(fridayOnly, new Date("2026-01-05T09:00:00Z"))?.day).toBe("FRIDAY");
  });

  it("wraps around the weekend to the start of the next week", () => {
    // Saturday 2026-01-10 12:00 — nothing left this week after Wednesday.
    expect(nextTrainingSlot(slots, new Date("2026-01-10T12:00:00Z"))?.id).toBe("mon-1");
    // Sunday 23:30 Lisbon (summer = 22:30 UTC, Sunday 2026-07-12).
    expect(nextTrainingSlot(slots, new Date("2026-07-12T22:30:00Z"))?.id).toBe("mon-1");
  });

  it("wraps a whole week when the only slot already started today", () => {
    const only = [slot("wed-1", "WEDNESDAY", "10:00")];
    const wedNoon = new Date("2026-01-07T12:00:00Z");
    expect(nextTrainingSlot(only, wedNoon)?.id).toBe("wed-1");
  });

  it("handles the DST change day itself", () => {
    const sunday = [slot("sun-1", "SUNDAY", "10:00")];
    // 2026-03-29 00:30 UTC = 00:30 WET → 10:00 is still ahead today.
    expect(nextTrainingSlot(sunday, new Date("2026-03-29T00:30:00Z"))?.id).toBe("sun-1");
    // 2026-03-29 09:30 UTC = 10:30 WEST → already started; wraps to next Sunday.
    expect(nextTrainingSlot(sunday, new Date("2026-03-29T09:30:00Z"))?.id).toBe("sun-1");
    const week = [...sunday, slot("mon-1", "MONDAY", "18:00")];
    expect(nextTrainingSlot(week, new Date("2026-03-29T09:30:00Z"))?.id).toBe("mon-1");
  });

  it("returns null for an empty schedule", () => {
    expect(nextTrainingSlot([], new Date("2026-01-05T09:00:00Z"))).toBeNull();
  });

  it("ignores slots on unknown days", () => {
    expect(nextTrainingSlot([slot("x", "FUNDAY", "10:00")], new Date("2026-01-05T09:00:00Z"))).toBeNull();
  });
});

describe("nextUpcomingTraining (exceptions + Europe/Lisbon)", () => {
  const richSlots: ScheduleSlot[] = [
    {
      ...slot("mon-1", "MONDAY", "18:30"),
      endTime: "20:00",
      modalities: [
        { id: "m1", name: "Boxe", slug: "boxe" },
        { id: "m2", name: "Kickboxing", slug: "kickboxing" },
      ],
    },
    slot("wed-1", "WEDNESDAY", "10:00"),
  ];

  it("returns the next open session with modalities", () => {
    const next = nextUpcomingTraining(richSlots, [], new Date("2026-01-05T09:00:00Z"));
    expect(next).toMatchObject({
      day: "MONDAY",
      startTime: "18:30",
      endTime: "20:00",
      relative: "today",
      fromException: false,
      modalities: ["Boxe", "Kickboxing"],
    });
  });

  it("skips CLOSED exception days", () => {
    const closed: ScheduleException = {
      id: "e1",
      startDate: "2026-01-05",
      endDate: "2026-01-05",
      kind: "CLOSED",
      title: "Feriado",
    };
    const next = nextUpcomingTraining(richSlots, [closed], new Date("2026-01-05T09:00:00Z"));
    expect(next).toMatchObject({ day: "WEDNESDAY", startTime: "10:00", relative: "weekday" });
  });

  it("uses SPECIAL_HOURS instead of regular slots on that day", () => {
    const special: ScheduleException = {
      id: "e2",
      startDate: "2026-01-05",
      endDate: "2026-01-05",
      kind: "SPECIAL_HOURS",
      title: "Véspera",
      specialStartTime: "10:00",
      specialEndTime: "12:00",
    };
    const next = nextUpcomingTraining(richSlots, [special], new Date("2026-01-05T09:00:00Z"));
    expect(next).toMatchObject({
      startTime: "10:00",
      endTime: "12:00",
      fromException: true,
      relative: "today",
      modalities: ["Boxe", "Kickboxing"],
    });
  });

  it("moves past today's started classes to the next day", () => {
    const next = nextUpcomingTraining(richSlots, [], new Date("2026-01-05T19:00:00Z"));
    expect(next).toMatchObject({ day: "WEDNESDAY", relative: "weekday" });
  });

  it("returns null when nothing is scheduled", () => {
    expect(nextUpcomingTraining([], [], new Date("2026-01-05T09:00:00Z"))).toBeNull();
  });
});

describe("relativeDayLabel / isSlotToday", () => {
  it("names today, tomorrow and other weekdays", () => {
    expect(relativeDayLabel("MONDAY", "MONDAY")).toBe("today");
    expect(relativeDayLabel("TUESDAY", "MONDAY")).toBe("tomorrow");
    expect(relativeDayLabel("WEDNESDAY", "MONDAY")).toBe("weekday");
    expect(relativeDayLabel("MONDAY", "SUNDAY")).toBe("tomorrow"); // wraps the week
    expect(relativeDayLabel("SUNDAY", "MONDAY")).toBe("weekday");
  });

  it("takes today as a parameter instead of reading the clock", () => {
    expect(isSlotToday(slots[0], "MONDAY")).toBe(true);
    expect(isSlotToday(slots[2], "MONDAY")).toBe(false);
    expect(isSlotToday(slots[2], "WEDNESDAY")).toBe(true);
  });
});

describe("schedule exceptions helpers", () => {
  const week = weekColumnsForYmd("2026-04-22", "WEDNESDAY");

  it("builds Mon–Sun columns for the Lisbon week", () => {
    expect(week.map((c) => c.day)).toEqual([
      "MONDAY",
      "TUESDAY",
      "WEDNESDAY",
      "THURSDAY",
      "FRIDAY",
      "SATURDAY",
      "SUNDAY",
    ]);
    expect(week[0].ymd).toBe("2026-04-20");
    expect(week[6].ymd).toBe("2026-04-26");
    expect(addDaysYmd("2026-04-20", 5)).toBe("2026-04-25");
  });

  it("hides Sunday unless there is a Sunday slot or exception", () => {
    const without = visibleWeekDays(week, slots, []);
    expect(without.map((c) => c.day)).not.toContain("SUNDAY");
    const withSlot = visibleWeekDays(week, [slot("sun", "SUNDAY", "10:00")], []);
    expect(withSlot.map((c) => c.day)).toContain("SUNDAY");
    const closed: ScheduleException = {
      id: "e",
      startDate: "2026-04-26",
      endDate: "2026-04-26",
      kind: "CLOSED",
      title: "Domingo",
    };
    expect(visibleWeekDays(week, slots, [closed]).map((c) => c.day)).toContain("SUNDAY");
  });

  it("picks CLOSED over SPECIAL_HOURS for the same day", () => {
    const rows: ScheduleException[] = [
      {
        id: "a",
        startDate: "2026-04-25",
        endDate: "2026-04-25",
        kind: "SPECIAL_HOURS",
        title: "Especial",
      },
      {
        id: "b",
        startDate: "2026-04-25",
        endDate: "2026-04-25",
        kind: "CLOSED",
        title: "Feriado",
      },
    ];
    expect(exceptionForDate(rows, "2026-04-25")?.kind).toBe("CLOSED");
  });

  it("localizes modality names from the catalogue", () => {
    const localized = withLocalizedSlotModalities(
      [
        {
          id: "1",
          day: "MONDAY",
          startTime: "18:00",
          endTime: "19:00",
          modality: "Boxe",
          modalities: [{ id: "m1", name: "Boxe", slug: "boxe" }],
        },
      ],
      [{ id: "m1", name: "Boxing", slug: "boxe" }],
    );
    expect(localized[0].modalities?.[0].name).toBe("Boxing");
    expect(filterSlotsByModalityId(localized, "m1")).toHaveLength(1);
  });

  it("hides level badges when every slot shares the default level", () => {
    expect(
      shouldShowLevelBadges([
        { ...slots[0], level: "All levels" },
        { ...slots[1], level: "Todos os níveis" },
      ]),
    ).toBe(false);
    expect(
      shouldShowLevelBadges([
        { ...slots[0], level: "Iniciados" },
        { ...slots[1], level: "Avançados" },
      ]),
    ).toBe(true);
  });

  it("finds an upcoming exception after the current week", () => {
    const notice = upcomingExceptionNotice(
      [
        {
          id: "e",
          startDate: "2026-05-01",
          endDate: "2026-05-01",
          kind: "CLOSED",
          title: "1 de Maio",
        },
      ],
      "2026-04-26",
      14,
    );
    expect(notice?.title).toBe("1 de Maio");
    expect(upcomingExceptionNotice([], "2026-04-26")).toBeNull();
  });

  it("notice window follows scheduleNoticeDaysAhead (default 14)", () => {
    const far = [
      { id: "f", startDate: "2026-05-20", endDate: "2026-05-20", kind: "CLOSED", title: "Longe" },
    ] as Parameters<typeof upcomingExceptionNotice>[0];
    expect(upcomingExceptionNotice(far, "2026-04-26")).toBeNull();
    expect(upcomingExceptionNotice(far, "2026-04-26", 30)?.title).toBe("Longe");
    expect(upcomingExceptionNotice(far, "2026-04-26", 5)).toBeNull();
  });

  it("fetch range covers the notice window when it goes past today+30", () => {
    const now = new Date("2026-04-22T12:00:00Z");
    const base = scheduleExceptionQueryRange(now);
    expect(base.to).toBe("2026-05-22");
    expect(scheduleExceptionQueryRange(now, 14).to).toBe("2026-05-22");
    const wide = scheduleExceptionQueryRange(now, 60);
    expect(wide.to).toBe(addDaysYmd(wide.week[wide.week.length - 1].ymd, 60));
    expect(wide.from).toBe(base.from);
  });
});
