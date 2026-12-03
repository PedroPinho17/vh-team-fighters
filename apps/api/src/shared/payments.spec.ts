import { describe, expect, it } from "vitest";
import {
  buildPaymentReminderMessage,
  buildWhatsAppReminderUrl,
  normalizeWhatsAppDigits,
} from "@vh/shared";

describe("normalizeWhatsAppDigits", () => {
  it("prefixes 9-digit PT mobiles with 351", () => {
    expect(normalizeWhatsAppDigits("912 345 678")).toBe("351912345678");
    expect(normalizeWhatsAppDigits("(91)234-5678")).toBe("351912345678");
  });

  it("normalizes +351 and 00351", () => {
    expect(normalizeWhatsAppDigits("+351 912 345 678")).toBe("351912345678");
    expect(normalizeWhatsAppDigits("00351912345678")).toBe("351912345678");
  });

  it("rejects invalid / short numbers", () => {
    expect(normalizeWhatsAppDigits(null)).toBeNull();
    expect(normalizeWhatsAppDigits("")).toBeNull();
    expect(normalizeWhatsAppDigits("123")).toBeNull();
    expect(normalizeWhatsAppDigits("812345678")).toBeNull();
  });
});

describe("buildWhatsAppReminderUrl", () => {
  it("builds wa.me URL with encoded text", () => {
    const url = buildWhatsAppReminderUrl("912345678", "Olá & pagar?");
    expect(url).toBe(
      `https://wa.me/351912345678?text=${encodeURIComponent("Olá & pagar?")}`,
    );
  });

  it("returns null for bad phones", () => {
    expect(buildWhatsAppReminderUrl("abc", "x")).toBeNull();
  });
});

describe("buildPaymentReminderMessage", () => {
  it("builds pending training reminder without emojis", () => {
    const msg = buildPaymentReminderMessage({
      kind: "TRAINING",
      memberName: "Ana Silva",
      planName: "Mensalidade Adulto",
      period: "2026-03",
      amountCents: 3500,
      dueDate: "2026-03-08",
      overdue: false,
    });
    expect(msg).toContain("mensalidade");
    expect(msg).toContain("35,00 €");
    expect(msg).toContain("08/03/2026");
    expect(msg).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
  });

  it("builds overdue membership reminder", () => {
    const msg = buildPaymentReminderMessage({
      kind: "MEMBERSHIP",
      memberName: "João",
      planName: "Quota Sócio Anual",
      period: "2026",
      amountCents: 1200,
      dueDate: "2026-01-08",
      overdue: true,
      clubName: "VH Team Fighters",
    });
    expect(msg).toContain("quota de sócio");
    expect(msg).toContain("em atraso");
    expect(msg).toContain("VH Team Fighters");
  });
});
