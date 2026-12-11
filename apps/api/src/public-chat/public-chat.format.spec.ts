import { describe, expect, it } from "vitest";
import {
  attachPlansToModalities,
  buildPlanEntry,
  buildScheduleEntries,
  eurosFromCents,
  periodicityLabel,
  truncate,
  weekdayLabel,
} from "./public-chat.format";

describe("public chat context formatting", () => {
  it("formats weekdays, periodicity, euros and truncation", () => {
    expect(weekdayLabel("WEDNESDAY")).toBe("quarta-feira");
    expect(weekdayLabel("SATURDAY")).toBe("sábado");
    expect(weekdayLabel("FUNDAY")).toBe("FUNDAY");
    expect(periodicityLabel("MONTHLY")).toBe("mensal");
    expect(periodicityLabel("ANNUAL")).toBe("anual");
    expect(periodicityLabel("WEEKLY")).toBe("weekly");
    expect(eurosFromCents(3500)).toBe("35,00");
    expect(eurosFromCents(1205)).toBe("12,05");
    expect(truncate("  abc  ", 10)).toBe("abc");
    expect(truncate("abcdefghij", 5)).toBe("abcd…");
  });

  it("builds a schedule entry with class name, modalities, weekday, times and coaches", () => {
    const entries = buildScheduleEntries(
      [
        {
          day: "WEDNESDAY",
          startTime: "18:30",
          endTime: "20:00",
          modality: "Muay Thai",
          level: "Todos os níveis",
          note: "Trazer luvas",
          slotModalities: [
            { modalityId: "m1", modality: { name: "Muay Thai", published: true } },
            { modalityId: "m2", modality: { name: "Oculta", published: false } },
          ],
        },
      ],
      new Map([
        ["m1", ["Mestre Rui"]],
        ["m2", ["Não publicado"]],
      ]),
    );
    expect(entries).toEqual([
      {
        className: "Muay Thai",
        modalities: ["Muay Thai"],
        weekday: "quarta-feira",
        startTime: "18:30",
        endTime: "20:00",
        level: "Todos os níveis",
        note: "Trazer luvas",
        coaches: ["Mestre Rui"],
      },
    ]);
  });

  it("falls back to the free-text label and omits empty optional fields", () => {
    const [entry] = buildScheduleEntries([
      { day: "MONDAY", startTime: "19:00", endTime: "20:00", modality: "Cycling", level: null, note: null },
    ]);
    expect(entry).toEqual({
      className: "Cycling",
      modalities: ["Cycling"],
      weekday: "segunda-feira",
      startTime: "19:00",
      endTime: "20:00",
    });
    const [blank] = buildScheduleEntries([
      { day: "MONDAY", startTime: "19:00", endTime: "20:00", modality: " ", level: null, note: null, slotModalities: null },
    ]);
    expect(blank.modalities).toEqual([]);
  });

  it("builds a plan entry with name, price, periodicity and included modalities", () => {
    expect(
      buildPlanEntry(
        { name: "Striking", description: "Boxe, Kickboxing", billingCycle: "MONTHLY", amountCents: 3500 },
        ["Boxe", "Kickboxing"],
      ),
    ).toEqual({
      name: "Striking",
      description: "Boxe, Kickboxing",
      billingCycle: "MONTHLY",
      periodicity: "mensal",
      priceEuros: "35,00",
      includedModalities: ["Boxe", "Kickboxing"],
    });
    const plain = buildPlanEntry({ name: "Anual", description: null, billingCycle: "ANNUAL", amountCents: 30000 });
    expect(plain).not.toHaveProperty("includedModalities");
    expect(plain).toMatchObject({ periodicity: "anual", priceEuros: "300,00", description: "" });
  });

  it("tells each modality which plans include it", () => {
    const modalities = attachPlansToModalities(
      [{ name: "Kickboxing" }, { name: "Cycling" }],
      [{ name: "Striking", includedModalities: ["Boxe", "Kickboxing"] }, { name: "Livre" }],
    );
    expect(modalities).toEqual([{ name: "Kickboxing", includedInPlans: ["Striking"] }, { name: "Cycling" }]);
  });
});