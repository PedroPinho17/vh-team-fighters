import { describe, expect, it } from "vitest";
import { formatCentsAsEuros } from "@vh/shared";
import {
  ALREADY_CONVERTED_MESSAGE,
  buildChargeOverrideBody,
  buildChargeUpdateBody,
  buildOneOffBody,
  buildPaymentBody,
  buildPaymentUpdateBody,
  canDeleteCharge,
  canDownloadPaymentReceipt,
  canEditChargeAmount,
  chargePeriodLabel,
  chargesExportDescriptor,
  exportTruncatedMessage,
  formatEuroDisplay,
  isAlreadyConvertedConflict,
  isOneOffPeriod,
  navShowsEmailReminders,
  pageInfo,
  pageSummaryText,
  planSelectOptions,
  reminderQueueCount,
  shouldShowConvertEnrollment,
} from "./billing-ui";

describe("formatEuroDisplay", () => {
  it("appends euro symbol for KPI amounts", () => {
    expect(formatEuroDisplay(3500)).toMatch(/35,00\s*€/);
    expect(formatEuroDisplay(0)).toMatch(/0,00\s*€/);
  });
});

describe("buildPaymentBody", () => {
  it("converts euros to cents for full and partial payments", () => {
    expect(
      buildPaymentBody({ euros: "35,00", method: "CASH", remainingCents: 3500 }),
    ).toEqual({ method: "CASH", amountCents: 3500 });
    expect(
      buildPaymentBody({
        euros: "10",
        method: "MBWAY",
        remainingCents: 3500,
        reference: "MB123",
        notes: "parcial",
      }),
    ).toEqual({
      method: "MBWAY",
      amountCents: 1000,
      reference: "MB123",
      notes: "parcial",
    });
  });

  it("rejects empty or oversized amounts", () => {
    expect(
      buildPaymentBody({ euros: "", method: "CASH", remainingCents: 100 }),
    ).toBeNull();
    expect(
      buildPaymentBody({ euros: "50", method: "CASH", remainingCents: 1000 }),
    ).toBeNull();
  });
});

describe("charges export names", () => {
  it("follows the active filter instead of always saying em falta", () => {
    expect(
      chargesExportDescriptor({ period: "2026-12", status: "", overdueOnly: false, format: "csv" }),
    ).toMatchObject({
      filename: "cobrancas-todas-2026-12.csv",
      label: "Exportar todas (CSV)",
      apiStatus: "all",
    });
    expect(
      chargesExportDescriptor({ period: "2026-12", status: "PAID", overdueOnly: false, format: "pdf" }),
    ).toMatchObject({ filename: "cobrancas-pagas-2026-12.pdf", label: "Exportar pagas (PDF)" });
    expect(
      chargesExportDescriptor({ period: "2026-12", status: "", overdueOnly: true, format: "csv" }),
    ).toMatchObject({ filename: "cobrancas-em-atraso-2026-12.csv" });
  });
});

describe("exportTruncatedMessage", () => {
  it("returns pt-PT warning when truncated header is true", () => {
    expect(exportTruncatedMessage(true)).toMatch(/truncad/i);
    expect(exportTruncatedMessage(false)).toBeNull();
  });
});

describe("reminders / convert gates", () => {
  it("gates email reminders on module flag", () => {
    expect(navShowsEmailReminders(true)).toBe(true);
    expect(navShowsEmailReminders(false)).toBe(false);
  });

  it("allows convert only for unconverted non-erased enrollments when payments on", () => {
    expect(
      shouldShowConvertEnrollment({
        paymentsEnabled: true,
        isAdmin: true,
        erasedAt: null,
        alreadyConverted: false,
      }),
    ).toBe(true);
    expect(
      shouldShowConvertEnrollment({
        paymentsEnabled: true,
        isAdmin: true,
        erasedAt: null,
        alreadyConverted: true,
      }),
    ).toBe(false);
    expect(
      shouldShowConvertEnrollment({
        paymentsEnabled: false,
        isAdmin: true,
        erasedAt: null,
        alreadyConverted: false,
      }),
    ).toBe(false);
    expect(
      shouldShowConvertEnrollment({
        paymentsEnabled: true,
        isAdmin: false,
        erasedAt: null,
        alreadyConverted: false,
      }),
    ).toBe(false);
  });
});

describe("formatCentsAsEuros sanity", () => {
  it("matches shared helper used by public plans", () => {
    expect(formatCentsAsEuros(3500)).toBe("35,00");
  });
});

describe("isAlreadyConvertedConflict", () => {
  it("only treats the already-converted 409 as converted", () => {
    expect(isAlreadyConvertedConflict(409, ALREADY_CONVERTED_MESSAGE)).toBe(true);
    expect(isAlreadyConvertedConflict(409, "Já existe um sócio com este número.")).toBe(false);
    expect(isAlreadyConvertedConflict(409, "Já existe um registo com estes dados.")).toBe(false);
    expect(isAlreadyConvertedConflict(400, ALREADY_CONVERTED_MESSAGE)).toBe(false);
  });
});

describe("pageInfo / pageSummaryText", () => {
  it("describes a middle page and enables both buttons", () => {
    const info = pageInfo(2, 50, 120, 50);
    expect(info).toEqual({ from: 51, to: 100, hasPrev: true, hasNext: true, needsPager: true });
    expect(pageSummaryText(info, 120)).toBe("A mostrar 51–100 de 120");
  });

  it("handles the last partial page", () => {
    const info = pageInfo(3, 50, 120, 20);
    expect(info.from).toBe(101);
    expect(info.to).toBe(120);
    expect(info.hasNext).toBe(false);
  });

  it("hides the pager when everything fits on one page", () => {
    const info = pageInfo(1, 50, 12, 12);
    expect(info.needsPager).toBe(false);
    expect(info.hasPrev).toBe(false);
    expect(pageSummaryText(info, 12)).toBe("A mostrar 1–12 de 12");
  });

  it("reports an empty list", () => {
    expect(pageSummaryText(pageInfo(1, 50, 0, 0), 0)).toBe("A mostrar 0 de 0");
  });
});

describe("reminderQueueCount", () => {
  it("sums before-due and overdue reminders", () => {
    expect(reminderQueueCount({ beforeDue: 2, overdue: 3 })).toBe(5);
    expect(reminderQueueCount({ beforeDue: 0, overdue: 0 })).toBe(0);
  });
});

describe("planSelectOptions", () => {
  const active = [{ id: "p1", name: "Mensal" }];

  it("lists active plans as-is", () => {
    expect(planSelectOptions(active, { id: "p1", name: "Mensal" })).toEqual([
      { id: "p1", label: "Mensal", disabled: false },
    ]);
  });

  it("adds an inactive current plan as a disabled option", () => {
    expect(planSelectOptions(active, { id: "old", name: "Antigo" })).toEqual([
      { id: "old", label: "Antigo (inativo)", disabled: true },
      { id: "p1", label: "Mensal", disabled: false },
    ]);
  });

  it("ignores a missing current plan", () => {
    expect(planSelectOptions(active, null)).toHaveLength(1);
  });
});

describe("one-off charges and edit helpers", () => {
  it("recognises the synthetic one-off period and labels it", () => {
    expect(isOneOffPeriod("OO0a1b2c3d")).toBe(true);
    expect(isOneOffPeriod("2026-03")).toBe(false);
    expect(chargePeriodLabel("OO0a1b2c3d")).toBe("Avulsa");
    expect(chargePeriodLabel("2026-03")).toBe("2026-03");
  });

  it("amount edit is allowed on pending or partial; delete stays blocked once money is in", () => {
    expect(canEditChargeAmount({ status: "PENDING" })).toBe(true);
    expect(canEditChargeAmount({ status: "PARTIAL" })).toBe(true);
    expect(canEditChargeAmount({ status: "WAIVED" })).toBe(false);
    expect(canEditChargeAmount({ status: "PAID" })).toBe(false);
    expect(canDeleteCharge({ status: "PENDING", paidCents: 0 })).toBe(true);
    expect(canDeleteCharge({ status: "PARTIAL", paidCents: 500 })).toBe(false);
  });

  it("comprovativo download needs the module on and paidCents > 0", () => {
    expect(canDownloadPaymentReceipt({ moduleEnabled: true, paidCents: 3500 })).toBe(true);
    expect(canDownloadPaymentReceipt({ moduleEnabled: true, paidCents: 1 })).toBe(true);
    expect(canDownloadPaymentReceipt({ moduleEnabled: true, paidCents: 0 })).toBe(false);
    expect(canDownloadPaymentReceipt({ moduleEnabled: false, paidCents: 3500 })).toBe(false);
  });

  it("buildOneOffBody validates and trims", () => {
    expect(
      buildOneOffBody({ memberId: "m1", euros: "12,50", dueDate: "2026-06-15", description: "  Kimono " }),
    ).toEqual({ memberId: "m1", amountCents: 1250, dueDate: "2026-06-15", description: "Kimono" });
    expect(
      buildOneOffBody({ memberId: "m1", euros: "5", dueDate: "2026-06-15", planId: "p1" }),
    ).toEqual({ memberId: "m1", amountCents: 500, dueDate: "2026-06-15", planId: "p1" });
    expect(buildOneOffBody({ memberId: "", euros: "5", dueDate: "2026-06-15" })).toBeNull();
    expect(buildOneOffBody({ memberId: "m1", euros: "0", dueDate: "2026-06-15" })).toBeNull();
    expect(buildOneOffBody({ memberId: "m1", euros: "abc", dueDate: "2026-06-15" })).toBeNull();
    expect(buildOneOffBody({ memberId: "m1", euros: "5", dueDate: "15/06/2026" })).toBeNull();
    // Same ceiling as the API (MAX_CHARGE_AMOUNT_CENTS = 1 000,00 EUR).
    expect(buildOneOffBody({ memberId: "m1", euros: "1000", dueDate: "2026-06-15" })?.amountCents).toBe(100_000);
    expect(buildOneOffBody({ memberId: "m1", euros: "1000,01", dueDate: "2026-06-15" })).toBeNull();
  });

  it("buildChargeUpdateBody only moves the due date", () => {
    const charge = { amountCents: 3000, dueDate: "2026-03-08" };
    expect(buildChargeUpdateBody(charge, { dueDate: "2026-03-08" })).toEqual({});
    expect(buildChargeUpdateBody(charge, { dueDate: "2026-04-01" })).toEqual({
      dueDate: "2026-04-01",
    });
    expect(buildChargeUpdateBody(charge, { dueDate: "" })).toBeNull();
  });

  it("buildChargeOverrideBody requires a reason and accepts 0 up to 100000 cents", () => {
    const charge = { amountCents: 3000 };
    expect(buildChargeOverrideBody(charge, { euros: "30,00", reason: "igual" })).toBeUndefined();
    expect(buildChargeOverrideBody(charge, { euros: "0", reason: "Oferta" })).toEqual({
      amountCents: 0,
      reason: "Oferta",
    });
    expect(buildChargeOverrideBody(charge, { euros: "1000,00", reason: "Tecto" })).toEqual({
      amountCents: 100_000,
      reason: "Tecto",
    });
    expect(buildChargeOverrideBody(charge, { euros: "35,00", reason: "  " })).toBeNull();
    expect(buildChargeOverrideBody(charge, { euros: "1000,01", reason: "Alto" })).toBeNull();
  });

  it("buildPaymentUpdateBody sends only what changed and keeps the day when untouched", () => {
    const payment = { amountCents: 1000, method: "CASH" as const, paidAt: "2026-03-10T12:00:00.000Z" };
    expect(buildPaymentUpdateBody(payment, { euros: "10,00", method: "CASH", paidAt: "2026-03-10" })).toEqual({});
    expect(buildPaymentUpdateBody(payment, { euros: "8,00", method: "CARD", paidAt: "2026-03-09" })).toEqual({
      amountCents: 800,
      method: "CARD",
      paidAt: "2026-03-09T12:00:00.000Z",
    });
    expect(buildPaymentUpdateBody(payment, { euros: "0", method: "CASH", paidAt: "2026-03-10" })).toBeNull();
    expect(buildPaymentUpdateBody(payment, { euros: "10", method: "CASH", paidAt: "" })).toBeNull();
  });
});
