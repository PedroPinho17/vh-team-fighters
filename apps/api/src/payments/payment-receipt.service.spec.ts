import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChargeKind, ChargeStatus, PaymentMethod } from "@vh/database";
import { mockQb } from "../testing/query-builder.mock";
import {
  RECEIPTS_MODULE_OFF,
  RECEIPT_NO_PAYMENT,
  PaymentReceiptService,
  receiptMailAttachment,
} from "./payment-receipt.service";

describe("PaymentReceiptService", () => {
  const charges = { findOne: vi.fn(), find: vi.fn() };
  const payments = { find: vi.fn(), findOne: vi.fn(), createQueryBuilder: vi.fn() };
  const settings = { find: vi.fn() };
  const homes = { find: vi.fn() };
  const modules = { isEnabled: vi.fn() };
  const media = { tryGetObjectBuffer: vi.fn() };
  let service: PaymentReceiptService;

  beforeEach(() => {
    vi.clearAllMocks();
    modules.isEnabled.mockResolvedValue(true);
    settings.find.mockResolvedValue([
      {
        clubName: "VH Team Fighters",
        associationAddress: "Rua X",
        associationWhatsapp: null,
        associationInstagram: null,
      },
    ]);
    homes.find.mockResolvedValue([{ logoKey: null }]);
    media.tryGetObjectBuffer.mockResolvedValue(null);
    payments.createQueryBuilder.mockReturnValue(mockQb({ getRawOne: { sum: "3500" } }));
    service = new PaymentReceiptService(
      charges as never,
      payments as never,
      settings as never,
      homes as never,
      modules as never,
      media as never,
    );
  });

  it("buildForCharge rejects when the module is off", async () => {
    modules.isEnabled.mockResolvedValue(false);
    await expect(service.buildForCharge("c1")).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.buildForCharge("c1")).rejects.toThrow(RECEIPTS_MODULE_OFF);
  });

  it("buildForCharge rejects unpaid charges", async () => {
    charges.findOne.mockResolvedValue({
      id: "c1",
      amountCents: 3500,
      kind: ChargeKind.MONTHLY,
      period: "2026-12",
      member: { fullName: "Ana", email: "a@x.pt", memberNumber: null, guardianEmail: null },
      plan: null,
    });
    payments.find.mockResolvedValue([]);
    await expect(service.buildForCharge("c1")).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.buildForCharge("c1")).rejects.toThrow(RECEIPT_NO_PAYMENT);
  });

  it("buildForCharge returns a PDF for a paid charge", async () => {
    charges.findOne.mockResolvedValue({
      id: "c1",
      amountCents: 3500,
      kind: ChargeKind.MONTHLY,
      period: "2026-12",
      member: {
        fullName: "Ana Silva",
        email: "ana@example.com",
        memberNumber: "12",
        guardianEmail: null,
      },
      plan: null,
    });
    payments.find.mockResolvedValue([
      {
        id: "p1",
        amountCents: 3500,
        method: PaymentMethod.CASH,
        paidAt: new Date("2026-12-10T12:00:00Z"),
        reference: null,
        notes: null,
      },
    ]);
    const file = await service.buildForCharge("c1");
    expect(file.buffer.subarray(0, 5).toString("utf8")).toBe("%PDF-");
    expect(file.filename).toMatch(/^comprovativo-COMP-2026-/);
  });

  it("buildForCharge 404s when the charge is missing", async () => {
    charges.findOne.mockResolvedValue(null);
    await expect(service.buildForCharge("missing")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("tryBuildAttachment returns null when the module is off", async () => {
    modules.isEnabled.mockResolvedValue(false);
    await expect(service.tryBuildAttachment({ paymentId: "p1" })).resolves.toBeNull();
  });

  it("tryBuildAttachment swallows PDF errors and returns null", async () => {
    modules.isEnabled.mockResolvedValue(true);
    payments.findOne.mockRejectedValue(new Error("db down"));
    await expect(service.tryBuildAttachment({ paymentId: "p1" })).resolves.toBeNull();
  });

  it("tryBuildAttachment builds a single-payment PDF when enabled", async () => {
    payments.findOne.mockResolvedValue({
      id: "p1",
      amountCents: 3500,
      method: PaymentMethod.TRANSFER,
      paidAt: new Date("2026-12-10T12:00:00Z"),
      reference: "MB123",
      notes: null,
      charge: {
        id: "c1",
        amountCents: 3500,
        kind: ChargeKind.MONTHLY,
        period: "2026-12",
        member: {
          fullName: "Ana",
          email: "ana@example.com",
          memberNumber: null,
          guardianEmail: null,
        },
        plan: null,
      },
    });
    const file = await service.tryBuildAttachment({ paymentId: "p1" });
    expect(file?.buffer.subarray(0, 5).toString("utf8")).toBe("%PDF-");
  });

  it("receiptMailAttachment exposes application/pdf", () => {
    const att = receiptMailAttachment({
      buffer: Buffer.from("%PDF-"),
      reference: "COMP-2026-ABCDEF",
      filename: "comprovativo-COMP-2026-ABCDEF.pdf",
    });
    expect(att.contentType).toBe("application/pdf");
    expect(att.filename).toContain("comprovativo-");
  });
});

describe("PaymentReceiptService — status helpers", () => {
  it("keeps ChargeStatus import used for open-balance queries", () => {
    expect(ChargeStatus.PARTIAL).toBe("PARTIAL");
  });
});
