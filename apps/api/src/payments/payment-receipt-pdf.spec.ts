import { describe, expect, it } from "vitest";
import { ChargeKind, PaymentMethod } from "@vh/database";
import {
  RECEIPT_DISCLAIMER,
  buildPaymentReceiptPdf,
  buildReceiptReference,
  chargeDescription,
  paymentMethodLabel,
} from "./payment-receipt-pdf";

/** PDFKit stores text as hex TJ arrays — decode them for assertions. */
function pdfHaystack(buf: Buffer): string {
  const raw = buf.toString("latin1");
  const decoded = [...raw.matchAll(/<([0-9a-fA-F]+)>/g)]
    .map((m) => Buffer.from(m[1]!, "hex").toString("latin1"))
    .join("");
  return `${raw}\n${decoded}`;
}

const baseInput = {
  referenceSourceId: "pay-stable-1",
  paidAt: "2026-12-10T15:00:00.000Z",
  method: PaymentMethod.CASH,
  reference: null as string | null,
  notes: null as string | null,
  amountPaidCents: 3500,
  chargeAmountCents: 3500,
  remainingCents: 0,
  athlete: {
    fullName: "Ana Silva",
    memberNumber: "12",
    email: "ana@example.com",
  },
  lines: [
    {
      description: "Mensalidade — dezembro de 2026",
      period: "2026-12",
      amountCents: 3500,
    },
  ],
  club: {
    name: "VH Team Fighters",
    address: "Rua São Roque 214, 4525-099 Várzea/Canedo",
    whatsapp: "+351912000000",
    instagram: "@vhteamfighters",
    logo: null as Buffer | null,
  },
};

describe("payment-receipt-pdf", () => {
  it("builds a deterministic COMP-YYYY-XXXXXX reference from id + year", () => {
    const a = buildReceiptReference("pay-stable-1", "2026-12-10T15:00:00.000Z");
    const b = buildReceiptReference("pay-stable-1", "2026-01-01T00:00:00.000Z");
    const c = buildReceiptReference("pay-other", "2026-12-10T15:00:00.000Z");
    expect(a).toMatch(/^COMP-2026-[0-9A-F]{6}$/);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  it("labels charge kinds and payment methods in pt-PT", () => {
    expect(chargeDescription(ChargeKind.MONTHLY, "2026-12")).toBe("Mensalidade — dezembro de 2026");
    expect(chargeDescription(ChargeKind.REGISTRATION, "INSCRICAO")).toBe("Taxa de inscrição");
    expect(chargeDescription(ChargeKind.MEMBERSHIP, "2026", "Sócio")).toContain("Quota");
    expect(paymentMethodLabel(PaymentMethod.MBWAY)).toBe("MB WAY");
    expect(paymentMethodLabel(PaymentMethod.TRANSFER)).toBe("Transferência");
  });

  it("produces a valid %PDF buffer with the non-fiscal disclaimer (full payment)", async () => {
    const file = await buildPaymentReceiptPdf(baseInput);
    expect(file.buffer.subarray(0, 5).toString("utf8")).toBe("%PDF-");
    expect(file.filename).toBe(`comprovativo-${file.reference}.pdf`);
    expect(file.reference).toMatch(/^COMP-2026-[0-9A-F]{6}$/);
    const text = pdfHaystack(file.buffer);
    expect(text).toContain("COMPROVATIVO DE PAGAMENTO");
    expect(text.toLowerCase()).toContain("comprovativo de pagamento");
    expect(text).toMatch(/n.o substitui fatura/i);
    expect(text).toContain("Ana Silva");
    expect(text).toContain("Pago");
    expect(text).not.toMatch(/Fatura-Recibo/i);
    expect(RECEIPT_DISCLAIMER).toMatch(/não substitui fatura/i);
  });

  it("marks partial payments with the remaining balance", async () => {
    const file = await buildPaymentReceiptPdf({
      ...baseInput,
      amountPaidCents: 1500,
      remainingCents: 2000,
    });
    const text = pdfHaystack(file.buffer);
    expect(text).toContain("Parcial");
    expect(text).toMatch(/em falta/i);
  });

  it("survives a missing or corrupt logo without failing", async () => {
    const ok = await buildPaymentReceiptPdf({
      ...baseInput,
      club: { ...baseInput.club, logo: Buffer.from("not-an-image") },
    });
    expect(ok.buffer.subarray(0, 5).toString("utf8")).toBe("%PDF-");

    const missing = await buildPaymentReceiptPdf({
      ...baseInput,
      club: { ...baseInput.club, logo: null },
    });
    expect(missing.buffer.subarray(0, 5).toString("utf8")).toBe("%PDF-");
  });

  it("keeps the same reference across re-downloads for the same source + year", async () => {
    const a = await buildPaymentReceiptPdf(baseInput);
    const b = await buildPaymentReceiptPdf(baseInput);
    expect(a.reference).toBe(b.reference);
    expect(a.filename).toBe(b.filename);
  });
});
