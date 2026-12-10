import { describe, expect, it } from "vitest";
import { ChargeKind, ChargeStatus } from "@vh/database";
import { buildChargesCsv, modalitiesLabel, renderChargesPdf, type ChargeRow } from "./charges-export";

function row(over: Partial<ChargeRow> = {}): ChargeRow {
  return {
    id: "c1",
    memberId: "m1",
    planId: "plan-old",
    kind: ChargeKind.MONTHLY,
    period: "2026-12",
    suggestedAmountCents: 3500,
    amountCents: 3500,
    amountOverridden: false,
    overrideReason: null,
    dueDate: "2026-12-08",
    status: ChargeStatus.PENDING,
    waivedReason: null,
    paidCents: 0,
    remainingCents: 3500,
    isOverdue: false,
    amountPendingConfirmation: false,
    member: {
      photoKey: null,
      id: "m1",
      fullName: "Ana Silva",
      email: "ana@example.com",
      phone: null,
      memberNumber: null,
      modalities: ["Boxe", "Kickboxing"],
      hasEmail: true,
      hasPhone: false,
    },
    plan: { id: "plan-old", name: "Mensalidade", kind: "TRAINING" },
    whatsappUrl: null,
    lastNotifiedAt: null,
    ...over,
  };
}

describe("charges export", () => {
  it("CSV has a Modalidades column and no Plano column", () => {
    const csv = buildChargesCsv([row()]);
    const header = csv.split(/\r?\n/)[0].replace(/^﻿/, "");
    expect(header).toContain("Modalidades");
    expect(header).not.toContain("Plano");
    expect(csv).toContain("Boxe, Kickboxing");
  });

  it("modalitiesLabel falls back when there are none", () => {
    expect(modalitiesLabel(row({ member: null }), "-")).toBe("-");
    expect(modalitiesLabel(row(), "")).toBe("Boxe, Kickboxing");
  });

  it("PDF renders with the new column and WinAnsi-safe branding", async () => {
    const pdf = await renderChargesPdf([row()], {
      title: "Cobranças",
      subtitle: "Período 2026-12 | Em falta",
      brand: { name: "VH Team Fighters", address: "Rua do Clube" },
    });
    expect(pdf.subarray(0, 5).toString("utf8")).toBe("%PDF-");
    const raw = pdf.toString("latin1");
    const decoded = [...raw.matchAll(/<([0-9a-fA-F]+)>/g)]
      .map((m) => Buffer.from(m[1]!, "hex").toString("latin1"))
      .join("");
    const text = `${raw}\n${decoded}`;
    expect(text).toContain("Modalidades");
    expect(text).toContain("Ana Silva");
    expect(text).toContain("VH Team Fighters");
    expect(text).not.toContain("□");
    expect(text).not.toMatch(/[\u2013\u2014]/);
  });
});

describe("members / registrations branded exports", () => {
  it("members PDF uses the shared layout", async () => {
    const { renderMembersPdf } = await import("../members/members-export");
    const pdf = await renderMembersPdf(
      [
        {
          memberNumber: "12",
          fullName: "Ana Silva",
          modalities: "Boxe",
          plan: "Mensalidade",
          period: "2026-12",
          paymentStatus: "PAID",
          amountCents: 3500,
          paidAt: "2026-12-01",
        },
      ],
      { title: "Atletas e sócios", subtitle: "Período 2026-12 | Pagaram" },
    );
    expect(pdf.subarray(0, 5).toString("utf8")).toBe("%PDF-");
  });
});
