import { describe, expect, it } from "vitest";
import { calculateMonthlyFeeCents } from "@vh/shared";
import type { BillingSettings, PriceGroup } from "./types";
import {
  billingExampleText,
  billingPutBody,
  emptyGroupForm,
  groupToForm,
  parseGroupPayload,
  simulateMonthlyFee, formatSendTime, remindersExampleText } from "./utils";

const group = (over: Partial<PriceGroup>): PriceGroup => ({
  id: "g1",
  name: "Adultos",
  monthlyPriceCents: 3500,
  addOnPriceCents: null,
  sortOrder: 0,
  active: true,
  amountPendingConfirmation: false,
  ...over,
});

describe("price group form", () => {
  it("round-trips a group through the form", () => {
    const g = group({ addOnPriceCents: 1500, sortOrder: 2 });
    expect(parseGroupPayload(groupToForm(g))).toEqual({
      name: "Adultos",
      monthlyPriceCents: 3500,
      addOnPriceCents: 1500,
      sortOrder: 2,
      active: true,
      amountPendingConfirmation: false,
    });
  });

  it("needs a name and valid amounts; the add-on and order are optional", () => {
    const form = { ...emptyGroupForm(5), name: " Jovens ", monthlyEuros: "25" };
    expect(parseGroupPayload(form)).toMatchObject({ name: "Jovens", monthlyPriceCents: 2500, addOnPriceCents: null, sortOrder: 5 });
    expect(parseGroupPayload({ ...form, sortOrder: "x" })?.sortOrder).toBe(0);
    expect(parseGroupPayload({ ...form, name: " " })).toBeNull();
    expect(parseGroupPayload({ ...form, monthlyEuros: "abc" })).toBeNull();
    expect(parseGroupPayload({ ...form, addOnEuros: "abc" })).toBeNull();
  });
});

describe("billingPutBody", () => {
  it("is null before the settings load", () => {
    expect(billingPutBody(null, { monthlyDueDay: 5 })).toBeNull();
  });

  it("sends the saved settings with the form's fields on top", () => {
    const settings = {
      registrationFeeCents: 2000,
      chargeRegistrationOnReactivate: false,
      prorateFirstMonth: true,
      monthlyDueDay: 8,
      monthlyGenerateDay: 1,
      graceDaysBeforeOverdue: 0,
      daysBeforeDueReminder: 3,
      daysAfterOverdueReminder: 1,
      whatsappGroupName: undefined,
      paymentInstructions: undefined,
    } as unknown as BillingSettings;
    expect(billingPutBody(settings, { monthlyDueDay: 10 })).toMatchObject({
      registrationFeeCents: 2000,
      monthlyDueDay: 10,
      whatsappGroupName: null,
      paymentInstructions: null,
      reminderSendTime: "09:00",
    });
    expect(billingPutBody({ ...settings, reminderSendTime: "18:30" }, {})?.reminderSendTime).toBe("18:30");
  });
});

describe("remindersExampleText", () => {
  const base = { monthlyDueDay: 8, daysBeforeDue: 3, graceDays: 0, daysAfterOverdue: 1, sendTime: "09:00" };

  it("says the day and hour each email goes out", () => {
    expect(remindersExampleText(base)).toBe(
      "Envio automático (hora de Lisboa): o email de lembrete («pagar até dia 8») sai a dia 5 às 09h00; o aviso de atraso sai a dia 9 às 09h00.",
    );
    expect(remindersExampleText({ ...base, graceDays: 2, daysAfterOverdue: 3, sendTime: "18:30" })).toContain(
      "o aviso de atraso sai a dia 13 às 18h30.",
    );
  });

  it("handles the same day, the month before and the month after", () => {
    expect(remindersExampleText({ ...base, daysBeforeDue: 0 })).toContain("sai no próprio dia 8 às 09h00");
    expect(remindersExampleText({ ...base, daysBeforeDue: 10 })).toContain("sai no fim do mês anterior às 09h00");
    expect(remindersExampleText({ ...base, daysBeforeDue: 7 })).toContain("sai a dia 1 às");
    expect(remindersExampleText({ ...base, daysAfterOverdue: 0 })).toContain("o aviso de atraso sai a dia 9");
    expect(remindersExampleText({ ...base, monthlyDueDay: 25, graceDays: 5, daysAfterOverdue: 2 })).toContain(
      "o aviso de atraso sai 7 dias depois do dia 25, já no mês seguinte às 09h00.",
    );
  });

  it("formats the hour, falling back to 09h00", () => {
    expect(formatSendTime("07:05")).toBe("07h05");
    expect(formatSendTime("bad")).toBe("09h00");
  });
});

describe("simulateMonthlyFee", () => {
  const a = group({ id: "a", monthlyPriceCents: 3500, addOnPriceCents: 1500 });
  const b = group({ id: "b", monthlyPriceCents: 3000 });

  it("needs group A", () => {
    expect(simulateMonthlyFee([a, b], "", "b")).toBeNull();
  });

  it("prices one group, or both when B is another group", () => {
    const one = calculateMonthlyFeeCents([{ id: "a", monthlyPriceCents: 3500, addOnPriceCents: 1500, active: true }]);
    expect(simulateMonthlyFee([a, b], "a", "a")).toEqual(one);
    expect(simulateMonthlyFee([a, b], "a", "")).toEqual(one);
    expect(simulateMonthlyFee([a, b], "a", "b")).toEqual(
      calculateMonthlyFeeCents([
        { id: "a", monthlyPriceCents: 3500, addOnPriceCents: 1500, active: true },
        { id: "b", monthlyPriceCents: 3000, addOnPriceCents: null, active: true },
      ]),
    );
  });
});

describe("billingExampleText", () => {
  it("adds the grace days and caps the overdue day at 28", () => {
    expect(billingExampleText(8, 1, 0)).toBe(
      "Exemplo: mensalidade gerada a dia 1, último dia para pagar a dia 8, em atraso a partir de dia 9.",
    );
    expect(billingExampleText(8, 1, 3)).toContain("em atraso a partir de dia 12.");
    expect(billingExampleText(27, 1, 5)).toContain("em atraso a partir de dia 28.");
  });
});
