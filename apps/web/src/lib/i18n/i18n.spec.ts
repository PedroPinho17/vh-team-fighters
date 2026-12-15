import { describe, expect, it } from "vitest";
import { PUBLIC_LOCALES } from "../locale";
import { dictionaryPacks, t, UI_COPY } from "../i18n";
import { ASSOCIATION_COPY } from "./association";
import { BACKOFFICE_COPY } from "./backoffice";
import { CHAT_COPY } from "./chat";
import { CLUB_COPY } from "./club";
import { CONTACT_HOME_COPY } from "./contact-home";
import { ENROLLMENT_COPY } from "./enrollment";
import { FORM_FIELDS_COPY } from "./form-fields";
import { isPack, localize, mapTree, pack } from "./pack";
import { PUSH_COPY } from "./push";
import { SCHEDULE_COPY, weekdayLabel, weekdayShortLabel } from "./schedule";
import { SITE_SHELL_COPY } from "./site-shell";

const AREAS = {
  SITE_SHELL_COPY,
  ENROLLMENT_COPY,
  CHAT_COPY,
  SCHEDULE_COPY,
  CONTACT_HOME_COPY,
  CLUB_COPY,
  ASSOCIATION_COPY,
  FORM_FIELDS_COPY,
  BACKOFFICE_COPY,
  PUSH_COPY,
};

/** Every key path down to a string (array items by index). */
function keyPaths(node: unknown, prefix = ""): string[] {
  if (Array.isArray(node)) return node.flatMap((item, i) => keyPaths(item, `${prefix}[${i}]`));
  if (node && typeof node === "object") {
    return Object.entries(node).flatMap(([key, value]) => keyPaths(value, prefix ? `${prefix}.${key}` : key));
  }
  return [prefix];
}

describe("the dictionary has the same keys in every language", () => {
  it("pt, en, es and fr give exactly the same key paths", () => {
    expect(PUBLIC_LOCALES).toEqual(["pt", "en", "es", "fr"]);
    const pt = keyPaths(t("pt")).sort();
    expect(pt.length).toBeGreaterThan(500);
    for (const locale of PUBLIC_LOCALES) {
      expect(keyPaths(t(locale)).sort(), locale).toEqual(pt);
    }
  });

  it("every pack has the four languages and nothing else", () => {
    for (const row of dictionaryPacks()) {
      expect(Object.keys(row).sort()).toEqual(["en", "es", "fr", "pt"]);
    }
  });
});

describe("the dictionary split by area", () => {
  it("UI_COPY holds each area once, in the original order, with no key in two areas", () => {
    const areaKeys = Object.values(AREAS).flatMap((area) => Object.keys(area));
    expect(new Set(areaKeys).size).toBe(areaKeys.length);
    expect(Object.keys(UI_COPY)).toEqual(areaKeys);
    for (const area of Object.values(AREAS)) {
      for (const [key, value] of Object.entries(area)) {
        expect(UI_COPY[key as keyof typeof UI_COPY]).toBe(value);
      }
    }
  });

  it("localize gives the same text as t() for one area", () => {
    for (const locale of PUBLIC_LOCALES) {
      expect(localize(PUSH_COPY.publicPush, locale)).toEqual(t(locale).publicPush);
      expect(localize(FORM_FIELDS_COPY.dateField, locale)).toEqual(t(locale).dateField);
      expect(localize(ENROLLMENT_COPY.enrollment, locale)).toEqual(t(locale).enrollment);
    }
  });

  it("weekday labels read the schedule area and fall back to the code", () => {
    for (const locale of PUBLIC_LOCALES) {
      for (const day of Object.keys(SCHEDULE_COPY.weekdays)) {
        expect(weekdayLabel(day, locale)).toBe(t(locale).weekdays[day]);
        expect(weekdayShortLabel(day, locale)).toBe(t(locale).weekdaysShort[day]);
      }
      expect(weekdayLabel("XYZ", locale)).toBe("XYZ");
      expect(weekdayShortLabel("XYZ", locale)).toBe("XYZ");
    }
  });
});

describe("pack helpers", () => {
  it("pack keeps the four languages in order", () => {
    expect(pack("a", "b", "c", "d")).toEqual({ pt: "a", en: "b", es: "c", fr: "d" });
  });

  it("isPack needs the four strings", () => {
    expect(isPack(pack("a", "b", "c", "d"))).toBe(true);
    expect(isPack({ pt: "a", en: "b", es: "c" })).toBe(false);
    expect(isPack(["a"])).toBe(false);
    expect(isPack(null)).toBe(false);
  });

  it("mapTree picks one language through objects and arrays and keeps other values", () => {
    const tree = { a: pack("1", "2", "3", "4"), list: [pack("x", "y", "z", "w")], n: 5 };
    expect(mapTree(tree, "es")).toEqual({ a: "3", list: ["z"], n: 5 });
  });
});
