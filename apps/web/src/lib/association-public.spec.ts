import { describe, expect, it } from "vitest";
import {
  ASSOCIATION_COUNTDOWN_MAX_DAYS,
  associationAnnouncementDismissKey,
  associationCountdownText,
  associationEventDateBox,
  formatAssociationBarDate,
  formatAssociationWeekday,
  isAssociationAnnouncementDismissed,
  associationCategoryPublicLabel,
  associationEventYmd,
  associationPostSection,
  buildAssociationEventIcs,
  daysBetweenYmd,
  fillAssociationCopy,
  formatAssociationEventDate,
  getNextAssociationEvent,
  groupAssociationPosts,
  parseAssociationEventTime,
  splitAssociationPostsByDate,
} from "./association-public";
import type { AssociationPost } from "./site-content";

function post(partial: Partial<AssociationPost> & Pick<AssociationPost, "id" | "title">): AssociationPost {
  return {
    category: "Noite temática",
    eventDate: null,
    eventTimeLabel: null,
    description: null,
    imageUrl: null,
    whatsappReservationEnabled: false,
    published: true,
    order: 0,
    ...partial,
  };
}

describe("association-public", () => {
  it("maps legacy enums and free-text categories to sections", () => {
    expect(associationPostSection("NOITE_TEMATICA")).toBe("nights");
    expect(associationPostSection("Noite temática")).toBe("nights");
    expect(associationPostSection("Novidade")).toBe("news");
    expect(associationPostSection(null)).toBe("other");
  });

  it("hides empty category badges on the public site", () => {
    const copy = {
      categories: {
        NOITE_TEMATICA: "Noite temática",
        EMENTA: "Ementa",
        ATIVIDADE: "Atividade",
        NOVIDADE: "Novidade",
      },
    };
    expect(associationCategoryPublicLabel("  ", copy)).toBeNull();
    expect(associationCategoryPublicLabel("NOITE_TEMATICA", copy)).toBe("Noite temática");
    expect(associationCategoryPublicLabel("Evento especial", copy)).toBe("Evento especial");
  });

  it("groups posts by section", () => {
    const grouped = groupAssociationPosts([
      { id: "1", title: "A", category: "EMENTA" } as never,
      { id: "2", title: "B", category: "Atividade" } as never,
    ]);
    expect(grouped.menus).toHaveLength(1);
    expect(grouped.activities).toHaveLength(1);
  });

  it("splits posts into upcoming and past by eventDate", () => {
    const { upcoming, past } = splitAssociationPostsByDate(
      [
        { id: "1", title: "Past", eventDate: "2026-01-01" } as never,
        { id: "2", title: "Soon", eventDate: "2026-12-20" } as never,
        { id: "3", title: "Today", eventDate: "2026-03-10" } as never,
        { id: "4", title: "No date" } as never,
      ],
      "2026-03-10",
    );
    expect(upcoming.map((p) => p.id)).toEqual(["3", "2"]);
    expect(past.map((p) => p.id)).toEqual(["1", "4"]);
  });
});

describe("getNextAssociationEvent", () => {
  const nowWinter = new Date("2026-11-24T15:00:00Z"); // Lisbon still 24 Nov

  it("picks the earliest published event within 7 days (day 7 included, day 8 excluded)", () => {
    const result = getNextAssociationEvent(
      [
        post({ id: "day8", title: "Too far", eventDate: "2026-12-02" }),
        post({ id: "day7", title: "Edge", eventDate: "2026-12-01" }),
        post({ id: "day3", title: "Soon", eventDate: "2026-11-27", order: 1 }),
        post({ id: "day3b", title: "Later order", eventDate: "2026-11-27", order: 2 }),
      ],
      nowWinter,
    );
    expect(result?.post.id).toBe("day3");
    expect(result?.state).toBe("soon");
    expect(result?.daysLeft).toBe(3);
  });

  it("includes the event on day 7 and excludes day 8", () => {
    const day7 = getNextAssociationEvent(
      [post({ id: "7", title: "In", eventDate: "2026-12-01" })],
      nowWinter,
    );
    const day8 = getNextAssociationEvent(
      [post({ id: "8", title: "Out", eventDate: "2026-12-02" })],
      nowWinter,
    );
    expect(day7?.daysLeft).toBe(7);
    expect(day7?.state).toBe("soon");
    expect(day8).toBeNull();
  });

  it("maps today / tomorrow / soon from daysLeft", () => {
    expect(
      getNextAssociationEvent(
        [post({ id: "t", title: "Hoje", eventDate: "2026-11-24" })],
        nowWinter,
      ),
    ).toMatchObject({ state: "today", daysLeft: 0 });
    expect(
      getNextAssociationEvent(
        [post({ id: "tm", title: "Amanhã", eventDate: "2026-11-25" })],
        nowWinter,
      ),
    ).toMatchObject({ state: "tomorrow", daysLeft: 1 });
  });

  it("ignores unpublished posts and past events", () => {
    expect(
      getNextAssociationEvent(
        [
          post({ id: "past", title: "Past", eventDate: "2026-11-20" }),
          post({
            id: "draft",
            title: "Draft",
            eventDate: "2026-11-26",
            published: false,
          }),
        ],
        nowWinter,
      ),
    ).toBeNull();
  });

  it("returns null after the event day in Europe/Lisbon", () => {
    expect(
      getNextAssociationEvent(
        [post({ id: "gone", title: "Gone", eventDate: "2026-11-23" })],
        nowWinter,
      ),
    ).toBeNull();
  });

  it("respects the Lisbon midnight boundary (WET)", () => {
    // 23:30 UTC on 24 Nov = still 24 Nov in Lisbon (WET)
    const beforeMidnight = getNextAssociationEvent(
      [post({ id: "t", title: "Hoje", eventDate: "2026-11-24" })],
      new Date("2026-11-24T23:30:00Z"),
    );
    expect(beforeMidnight?.state).toBe("today");

    // 00:30 UTC on 25 Nov = 25 Nov in Lisbon
    const afterMidnight = getNextAssociationEvent(
      [post({ id: "t", title: "Hoje", eventDate: "2026-11-24" })],
      new Date("2026-11-25T00:30:00Z"),
    );
    expect(afterMidnight).toBeNull();
  });

  it("respects Lisbon DST (WEST) around midnight", () => {
    // 22:30 UTC 6 Jul = 23:30 WEST → still 6 Jul
    expect(
      getNextAssociationEvent(
        [post({ id: "d", title: "DST", eventDate: "2026-07-06" })],
        new Date("2026-07-06T22:30:00Z"),
      )?.state,
    ).toBe("today");

    // 23:30 UTC 6 Jul = 00:30 WEST 7 Jul → event of 6 Jul is past
    expect(
      getNextAssociationEvent(
        [post({ id: "d", title: "DST", eventDate: "2026-07-06" })],
        new Date("2026-07-06T23:30:00Z"),
      ),
    ).toBeNull();

    // Same instant should select a 7 Jul event as "today"
    expect(
      getNextAssociationEvent(
        [post({ id: "n", title: "Next", eventDate: "2026-07-07" })],
        new Date("2026-07-06T23:30:00Z"),
      ),
    ).toMatchObject({ state: "today", daysLeft: 0 });
  });

  it("dismisses per event, and still reads older postId:state cookies", () => {
    expect(associationAnnouncementDismissKey("abc")).toBe("abc");
    expect(isAssociationAnnouncementDismissed("abc", "abc")).toBe(true);
    expect(isAssociationAnnouncementDismissed("abc:soon", "abc")).toBe(true);
    expect(isAssociationAnnouncementDismissed("abcd", "abc")).toBe(false);
    expect(isAssociationAnnouncementDismissed("xyz:soon", "abc")).toBe(false);
    expect(isAssociationAnnouncementDismissed(null, "abc")).toBe(false);
    expect(isAssociationAnnouncementDismissed("abc", "")).toBe(false);
  });

  it("counts down from 14 days: today, tomorrow, then «Faltam n dias»", () => {
    const copy = { badgeToday: "Hoje", badgeTomorrow: "Amanhã", badgeSoon: "Faltam {n} dias" };
    expect(associationCountdownText(0, copy)).toBe("Hoje");
    expect(associationCountdownText(1, copy)).toBe("Amanhã");
    expect(associationCountdownText(6, copy)).toBe("Faltam 6 dias");
    expect(associationCountdownText(ASSOCIATION_COUNTDOWN_MAX_DAYS, copy)).toBe("Faltam 14 dias");
    expect(associationCountdownText(15, copy)).toBe("");
    expect(associationCountdownText(-1, copy)).toBe("");
    expect(associationCountdownText(Number.NaN, copy)).toBe("");
  });
});

describe("association ICS", () => {
  it("parses times from free-text labels", () => {
    expect(parseAssociationEventTime("a partir das 20h")).toEqual({ hour: 20, minute: 0 });
    expect(parseAssociationEventTime("20:30–22:00")).toEqual({ hour: 20, minute: 30 });
    expect(parseAssociationEventTime("sem hora")).toBeNull();
  });

  it("builds a timed ICS with CRLF, escapes, location and TZID", () => {
    const ics = buildAssociationEventIcs({
      id: "evt1",
      title: "Noite, Francesinha; edição",
      description: "Linha 1\nLinha 2",
      location: "R. Principal, Lobão",
      eventDate: "2026-11-27",
      eventTimeLabel: "a partir das 20h",
      now: new Date("2026-11-20T12:00:00Z"),
    });
    expect(ics.includes("\r\n")).toBe(true);
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("DTSTART;TZID=Europe/Lisbon:20261127T200000");
    expect(ics).toContain("SUMMARY:Noite\\, Francesinha\\; edição");
    expect(ics).toContain("DESCRIPTION:Linha 1\\nLinha 2");
    expect(ics).toContain("LOCATION:R. Principal\\, Lobão");
    expect(ics.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
  });

  it("falls back to all-day VALUE=DATE when no time can be parsed", () => {
    const ics = buildAssociationEventIcs({
      id: "allday",
      title: "Ementa",
      eventDate: "2026-11-28",
      eventTimeLabel: "consultar Instagram",
    });
    expect(ics).toContain("DTSTART;VALUE=DATE:20261128");
    expect(ics).not.toContain("TZID=");
  });
});

describe("association date formatting", () => {
  it("formats a full localized date with weekday", () => {
    const label = formatAssociationEventDate("2026-11-27", "pt");
    expect(label.toLowerCase()).toContain("2026");
    expect(label.toLowerCase()).toMatch(/sexta|feira/);
    expect(label).toMatch(/27/);
  });

  it("formats ISO timestamps without throwing", () => {
    const label = formatAssociationEventDate("2026-11-27T20:30:00.000Z", "pt");
    expect(label.toLowerCase()).toContain("2026");
    expect(label).toMatch(/27/);
  });

  it("returns an empty string for invalid dates instead of throwing", () => {
    expect(formatAssociationEventDate("not-a-date", "pt")).toBe("");
    expect(formatAssociationEventDate("", "pt")).toBe("");
    expect(formatAssociationEventDate(new Date("invalid"), "pt")).toBe("");
  });

  it("fills copy templates", () => {
    expect(fillAssociationCopy("Faltam {n} dias", { n: 3 })).toBe("Faltam 3 dias");
    expect(
      fillAssociationCopy("Olá! Queria reservar para {title} ({data})", {
        title: "Noite",
        data: "27 nov",
      }),
    ).toBe("Olá! Queria reservar para Noite (27 nov)");
    expect(
      fillAssociationCopy("Associação {clubName}", { clubName: "VH Team Fighters" }),
    ).toBe("Associação VH Team Fighters");
    expect(fillAssociationCopy("Logótipo da {name}", { name: "VH Team Fighters" })).toBe(
      "Logótipo da VH Team Fighters",
    );
    expect(
      fillAssociationCopy("Procuras o ginásio? Fica em {address}", {
        address: "R. Principal n.º 104, Lobão",
      }),
    ).toBe("Procuras o ginásio? Fica em R. Principal n.º 104, Lobão");
  });

  it("computes day gaps on ISO dates", () => {
    expect(daysBetweenYmd("2026-11-24", "2026-12-01")).toBe(7);
    expect(daysBetweenYmd("2026-11-24", "2026-11-24")).toBe(0);
  });

  it("counts days for a date-only string, an ISO datetime and a mix of both", () => {
    expect(daysBetweenYmd("2026-12-11", "2026-12-15")).toBe(4);
    expect(daysBetweenYmd("2026-12-11", "2026-12-15T00:00:00.000Z")).toBe(4);
    expect(daysBetweenYmd("2026-12-11T09:30:00+01:00", "2026-12-15T23:59:00.000Z")).toBe(4);
  });

  it("returns NaN (never a wrong count) for an invalid date, and event ymd is null", () => {
    expect(daysBetweenYmd("2026-12-11", "não é data")).toBeNaN();
    expect(daysBetweenYmd("2026-12-11", "2026-13-45")).toBeNaN();
    expect(daysBetweenYmd("", "2026-12-15")).toBeNaN();
    expect(associationEventYmd("2026-02-30")).toBeNull();
    expect(associationEventYmd(null)).toBeNull();
    expect(associationEventYmd(" 2026-12-15T00:00:00.000Z ")).toBe("2026-12-15");
  });

  it("gives a whole number of days when the API sends the event date as an ISO datetime", () => {
    const result = getNextAssociationEvent(
      [post({ id: "sarrabulho", title: "Papas de Sarrabulho", eventDate: "2026-12-15T00:00:00.000Z" })],
      new Date("2026-12-11T10:00:00Z"),
    );
    expect(result?.daysLeft).toBe(4);
    expect(Number.isNaN(result?.daysLeft)).toBe(false);
    expect(result?.state).toBe("soon");
  });

  it("ignores events whose date is invalid instead of failing", () => {
    expect(
      getNextAssociationEvent(
        [post({ id: "x", title: "Sem data válida", eventDate: "em breve" })],
        new Date("2026-12-11T10:00:00Z"),
      ),
    ).toBeNull();
  });
});

describe("association dates in words", () => {
  it("writes the month in words in every language, never as a number", () => {
    expect(associationEventDateBox("2026-12-21", "pt")).toEqual({ day: "21", month: "DEZ" });
    expect(associationEventDateBox("2026-12-21", "en")).toEqual({ day: "21", month: "DEC" });
    expect(associationEventDateBox("2026-12-21", "es")).toEqual({ day: "21", month: "DIC" });
    expect(associationEventDateBox("2026-12-21", "fr")).toEqual({ day: "21", month: "DÉC" });
    expect(associationEventDateBox("", "pt")).toEqual({ day: "", month: "" });
  });

  it("gives the bar the short weekday, day and month («segunda, 21 dez»)", () => {
    expect(formatAssociationBarDate("2026-12-21", "pt")).toBe("segunda, 21 dez");
    expect(formatAssociationBarDate("2026-12-21", "en")).toBe("mon, 21 dec");
    expect(formatAssociationWeekday("2026-12-21", "pt")).toBe("segunda-feira");
  });
});
