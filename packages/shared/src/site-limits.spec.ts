import { describe, expect, it } from "vitest";
import {
  SITE_LIMIT_DEFAULTS,
  emailDomainForLog,
  resolveAppShortName,
  resolveEnrollmentNotifyEmail,
  resolveSiteLimit,
} from "./site-limits";
import { lisbonTodayYmd, splitEventsByDate } from "./upcoming-events";

describe("resolveSiteLimit", () => {
  it("falls back to the old hardcoded defaults", () => {
    expect(SITE_LIMIT_DEFAULTS).toEqual({
      associationBarDaysBefore: 7,
      scheduleNoticeDaysAhead: 14,
      homeNewsCount: 3,
      homeEventsCount: 3,
      homeFeaturedMax: 3,
      footerSponsorsMax: 8,
    });
    expect(resolveSiteLimit("homeNewsCount", null)).toBe(3);
    expect(resolveSiteLimit("scheduleNoticeDaysAhead", undefined)).toBe(14);
    expect(resolveSiteLimit("footerSponsorsMax", Number.NaN)).toBe(8);
  });

  it("keeps values inside the range and rejects values outside", () => {
    expect(resolveSiteLimit("associationBarDaysBefore", 0)).toBe(0);
    expect(resolveSiteLimit("associationBarDaysBefore", 61)).toBe(7);
    expect(resolveSiteLimit("scheduleNoticeDaysAhead", 0)).toBe(14);
    expect(resolveSiteLimit("scheduleNoticeDaysAhead", 60)).toBe(60);
    expect(resolveSiteLimit("homeFeaturedMax", 12)).toBe(12);
    expect(resolveSiteLimit("homeEventsCount", 13)).toBe(3);
    expect(resolveSiteLimit("footerSponsorsMax", 0)).toBe(0);
    expect(resolveSiteLimit("footerSponsorsMax", 25)).toBe(8);
    expect(resolveSiteLimit("homeNewsCount", 4.7)).toBe(4);
  });
});

describe("resolveEnrollmentNotifyEmail", () => {
  it("uses setting, then env, then contact email", () => {
    expect(
      resolveEnrollmentNotifyEmail({ setting: "a@x.pt", env: "b@x.pt", contactEmail: "c@x.pt" }),
    ).toBe("a@x.pt");
    expect(resolveEnrollmentNotifyEmail({ setting: " ", env: " b@x.pt ", contactEmail: "c@x.pt" })).toBe(
      "b@x.pt",
    );
    expect(resolveEnrollmentNotifyEmail({ setting: null, env: "nope", contactEmail: "c@x.pt" })).toBe(
      "c@x.pt",
    );
    expect(resolveEnrollmentNotifyEmail({})).toBeNull();
  });

  it("logs only the domain", () => {
    expect(emailDomainForLog("ana@clube.pt")).toBe("clube.pt");
    expect(emailDomainForLog("invalid")).toBe("?");
  });
});

describe("resolveAppShortName", () => {
  it("uses the setting (max 12) or keeps the current VHTF", () => {
    expect(resolveAppShortName("  Clube VH ")).toBe("Clube VH");
    expect(resolveAppShortName("abcdefghijklmnop")).toBe("abcdefghijkl");
    expect(resolveAppShortName(null)).toBe("VHTF");
    expect(resolveAppShortName("   ")).toBe("VHTF");
  });
});

describe("splitEventsByDate", () => {
  const events = [
    { id: "past-old", date: "2026-01-02T10:00:00.000Z" },
    { id: "later", date: "2026-12-20T10:00:00.000Z" },
    { id: "today", date: "2026-12-11T09:00:00.000Z" },
    { id: "past-new", date: "2026-12-10T20:00:00.000Z" },
  ];

  it("keeps today and later, soonest first; past newest first", () => {
    const { upcoming, past } = splitEventsByDate(events, "2026-12-11");
    expect(upcoming.map((e) => e.id)).toEqual(["today", "later"]);
    expect(past.map((e) => e.id)).toEqual(["past-new", "past-old"]);
  });

  it("accepts Date objects", () => {
    const { upcoming } = splitEventsByDate(
      [{ date: new Date("2026-12-12T00:00:00Z") }, { date: new Date("2026-12-01T00:00:00Z") }],
      "2026-12-11",
    );
    expect(upcoming).toHaveLength(1);
  });

  it("lisbonTodayYmd uses Europe/Lisbon", () => {
    // 23:30 UTC on 30 June = 00:30 on 1 July in Lisbon (summer time).
    expect(lisbonTodayYmd(new Date("2026-06-30T23:30:00Z"))).toBe("2026-07-01");
    expect(lisbonTodayYmd(new Date("2026-12-11T12:00:00Z"))).toBe("2026-12-11");
  });
});
