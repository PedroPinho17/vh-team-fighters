import { FORMAT_TIME_ZONE } from "./format";

/** Today's calendar date (YYYY-MM-DD) in Europe/Lisbon. */
export function lisbonTodayYmd(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: FORMAT_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function isoOf(date: string | Date): string {
  return typeof date === "string" ? date : date.toISOString();
}

/**
 * Split events into upcoming (date ≥ today, soonest first) and past (newest first).
 * Same rule as the public /eventos page; `todayYmd` is a Europe/Lisbon YYYY-MM-DD.
 */
export function splitEventsByDate<T extends { date: string | Date }>(
  events: readonly T[],
  todayYmd: string,
): { upcoming: T[]; past: T[] } {
  const upcoming = events
    .filter((e) => isoOf(e.date) >= todayYmd)
    .sort((a, b) => isoOf(a.date).localeCompare(isoOf(b.date)));
  const past = events
    .filter((e) => isoOf(e.date) < todayYmd)
    .sort((a, b) => isoOf(b.date).localeCompare(isoOf(a.date)));
  return { upcoming, past };
}
