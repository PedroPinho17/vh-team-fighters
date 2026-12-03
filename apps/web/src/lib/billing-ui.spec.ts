import { describe, expect, it } from "vitest";
import { formatCentsAsEuros } from "@vh/shared";
import {
  buildPaymentBody,
  exportTruncatedMessage,
  formatEuroDisplay,
  isWhatsAppActionVisible,
  navShowsEmailReminders,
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
