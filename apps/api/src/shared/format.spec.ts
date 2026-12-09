import { describe, expect, it } from "vitest";
import {
  APP_LANGS,
  FORMAT_BCP47,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatPercent,
  formatRelativeTime,
  formatTime,
  formatWeekday,
  getFormat,
  resolveAppLang,
  toValidDate,
  zonedDateParts,
  parseEurosToCents,
  formatCentsAsEuros,
} from "@vh/shared";

describe("resolveAppLang / getFormat", () => {
  it("maps app langs to BCP 47 tags", () => {
    expect(FORMAT_BCP47).toEqual({
      pt: "pt-PT",
      en: "en-GB",
      es: "es-ES",
      fr: "fr-FR",
    });
    for (const lang of APP_LANGS) {
      expect(getFormat(lang).locale).toBe(FORMAT_BCP47[lang]);
      expect(getFormat(lang).lang).toBe(lang);
      expect(getFormat(lang).timeZone).toBe("Europe/Lisbon");
    }
  });

  it("falls back to Portuguese for unknown languages", () => {
    expect(resolveAppLang("de")).toBe("pt");
    expect(resolveAppLang("xx")).toBe("pt");
    expect(resolveAppLang(null)).toBe("pt");
    expect(getFormat("klingon").locale).toBe("pt-PT");
  });

  it("accepts BCP 47 tags", () => {
    expect(resolveAppLang("en-GB")).toBe("en");
    expect(resolveAppLang("pt-PT")).toBe("pt");
    expect(resolveAppLang("fr-fr")).toBe("fr");
  });
});

describe("toValidDate", () => {
  it("parses ISO calendar days at noon UTC", () => {
    const d = toValidDate("2026-03-29");
    expect(d?.toISOString()).toBe("2026-03-29T12:00:00.000Z");
  });

  it("rejects garbage", () => {
    expect(toValidDate("não-é-data")).toBeNull();
    expect(toValidDate("")).toBeNull();
    expect(toValidDate(null)).toBeNull();
  });
});

describe("formatDate / formatDateTime / formatTime (Europe/Lisbon)", () => {
  it("formats a civil day as day/month/year in every language", () => {
    for (const lang of APP_LANGS) {
      const { formatDate: fd } = getFormat(lang);
      expect(fd("2026-12-09")).toMatch(/09[/.-]12[/.-]2026/);
    }
  });

  it("formats date+time in 24h (Lisbon = UTC in winter)", () => {
    const winter = new Date("2026-01-15T18:00:00.000Z");
    expect(formatDateTime(winter)).toMatch(/15[/.-]01[/.-]2026/);
    expect(formatDateTime(winter)).toMatch(/18:00/);
    expect(formatTime(winter)).toBe("18:00");
    expect(getFormat("en").formatTime(winter)).toBe("18:00");
  });

  it("formats date+time with WEST offset in summer", () => {
    const summer = new Date("2026-07-15T18:00:00.000Z");
    expect(getFormat("pt").formatTime(summer)).toBe("19:00");
    expect(getFormat("en").formatTime(summer)).toBe("19:00");
    expect(getFormat("es").formatTime(summer)).toBe("19:00");
    expect(getFormat("fr").formatTime(summer)).toBe("19:00");
  });

  it("respects DST: spring forward 29 Mar 2026", () => {
    const after = new Date("2026-03-29T01:30:00.000Z");
    expect(formatTime(after)).toBe("02:30");
    expect(zonedDateParts(after)).toMatchObject({ day: 29, month: 3, hour: 2, minute: 30 });
  });

  it("respects DST: fall back 25 Oct 2026", () => {
    const after = new Date("2026-10-25T01:30:00.000Z");
    expect(formatTime(after)).toBe("01:30");
  });

  it("returns an em dash for invalid input", () => {
    expect(formatDate(null)).toBe("—");
    expect(formatDateTime("x")).toBe("—");
    expect(formatTime(undefined)).toBe("—");
  });
});

describe("formatMonth / formatWeekday in four languages", () => {
  it("formats December 2026", () => {
    expect(getFormat("pt").formatMonth("2026-12-09").toLowerCase()).toContain("dezembro");
    expect(getFormat("en").formatMonth("2026-12-09").toLowerCase()).toContain("december");
    expect(getFormat("es").formatMonth("2026-12-09").toLowerCase()).toContain("diciembre");
    expect(getFormat("fr").formatMonth("2026-12-09").toLowerCase()).toContain("décembre");
  });

  it("formats weekday", () => {
    expect(getFormat("pt").formatWeekday("2026-12-09").toLowerCase()).toContain("quarta");
    expect(getFormat("en").formatWeekday("2026-12-09").toLowerCase()).toContain("wednesday");
    expect(formatWeekday("2026-12-09").toLowerCase()).toContain("quarta");
  });
});

describe("formatCurrency / formatNumber / formatPercent", () => {
  it("formats cents as EUR in pt and en", () => {
    expect(getFormat("pt").formatCurrency(3500)).toBe("35,00 €");
    expect(getFormat("en").formatCurrency(3500)).toBe("€35.00");
    expect(getFormat("es").formatCurrency(3500)).toBe("35,00 €");
    expect(getFormat("fr").formatCurrency(3500)).toBe("35,00 €");
    expect(formatCurrency(5)).toBe("0,05 €");
  });

  it("formats numbers with locale decimals", () => {
    expect(getFormat("pt").formatNumber(1234.5)).toMatch(/1[\s.]?234,5/);
    expect(getFormat("en").formatNumber(1234.5)).toMatch(/1[,]?234\.5/);
  });

  it("formats percentages", () => {
    expect(getFormat("pt").formatPercent(0.155)).toBe("15,5%");
    expect(getFormat("en").formatPercent(0.155)).toMatch(/15\.5%/);
    expect(formatPercent(15.5, { alreadyPercent: true })).toBe("15,5%");
  });

  it("formatCentsInput / formatCentsAsEuros follow the language", () => {
    expect(getFormat("pt").formatCentsInput(3550)).toBe("35,50");
    expect(getFormat("en").formatCentsInput(3550)).toBe("35.50");
    expect(formatCentsAsEuros(3550, "pt")).toBe("35,50");
    expect(formatCentsAsEuros(3550, "en")).toBe("35.50");
  });

  it("formatList joins with a locale conjunction", () => {
    expect(getFormat("pt").formatList(["Boxe", "Kickboxing", "Muay Thai"])).toMatch(
      /Boxe.*Kickboxing.*Muay Thai/,
    );
    expect(getFormat("en").formatList(["Boxing", "Kickboxing"])).toMatch(/Boxing.*Kickboxing/);
  });
});

describe("formatRelativeTime", () => {
  const now = new Date("2026-06-15T12:00:00.000Z");

  it("describes the past", () => {
    const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);
    const pt = getFormat("pt").formatRelativeTime(twoDaysAgo, now).toLowerCase();
    const en = getFormat("en").formatRelativeTime(twoDaysAgo, now).toLowerCase();
    expect(pt).toMatch(/anteontem|há 2 dias/);
    expect(en).toMatch(/yesterday|2 days ago|day before yesterday/);
  });

  it("describes the near future", () => {
    const inThreeHours = new Date(now.getTime() + 3 * 60 * 60 * 1000);
    const label = formatRelativeTime(inThreeHours, now).toLowerCase();
    expect(label).toMatch(/dentro de 3 horas|daqui a 3 horas/);
  });
});

describe("zonedDateParts", () => {
  it("returns YYYY-MM and YMD in Lisbon", () => {
    const parts = zonedDateParts(new Date("2026-07-01T00:30:00.000Z"));
    expect(parts.ymd).toBe("2026-07-01");
    expect(parts.yearMonth).toBe("2026-07");
    expect(parts.hour).toBe(1);
  });
});

describe("parseEurosToCents (comma and dot)", () => {
  it("accepts 35,50 and 35.50 in every language context", () => {
    expect(parseEurosToCents("35,50")).toEqual({ ok: true, value: 3550 });
    expect(parseEurosToCents("35.50")).toEqual({ ok: true, value: 3550 });
    expect(parseEurosToCents("1.234,56")).toEqual({ ok: true, value: 123456 });
  });
});
