import { describe, expect, it } from "vitest";
import { formatCentsAsEuros } from "@vh/shared";
import {
  ALREADY_CONVERTED_MESSAGE,
  buildPaymentBody,
  chargesExportDescriptor,
  exportTruncatedMessage,
  formatEuroDisplay,
  isAlreadyConvertedConflict,
  isWhatsAppActionVisible,
  navShowsEmailReminders,
  pageInfo,
  pageSummaryText,
  planSelectOptions,
  reminderQueueCount,
  shouldShowConvertEnrollment,
} from "./billing-ui";

describe("formatEuroDisplay", () => {
  it("appends euro symbol for KPI amounts", () => {
    expect(formatEuroDisplay(3500)).toBe("35,00 €");
    expect(formatEuroDisplay(0)).toBe("0,00 €");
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

describe("WhatsApp / reminders / convert gates", () => {
  it("shows WhatsApp only for unpaid charges with a url", () => {
    expect(
      isWhatsAppActionVisible({ status: "PENDING", whatsappUrl: "https://wa.me/351" }),
    ).toBe(true);
    expect(
      isWhatsAppActionVisible({ status: "PARTIAL", whatsappUrl: "https://wa.me/351" }),
    ).toBe(true);
    expect(isWhatsAppActionVisible({ status: "PAID", whatsappUrl: "https://wa.me/351" })).toBe(
      false,
    );
    expect(isWhatsAppActionVisible({ status: "PENDING", whatsappUrl: null })).toBe(false);
  });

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
