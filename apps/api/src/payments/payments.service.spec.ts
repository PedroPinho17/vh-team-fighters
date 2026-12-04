import { beforeEach, describe, expect, it, vi } from "vitest";
import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import {
  Charge,
  ChargeStatus,
  Payment,
  PaymentMethod,
  PlanKind,
} from "@vh/database";
import { mockQb } from "../testing/query-builder.mock";
import { PaymentsService } from "./payments.service";

function paymentRow(over: Record<string, unknown> = {}) {
  return {
    id: "pay-1",
    chargeId: "c1",
    memberId: "m1",
    amountCents: 1500,
    method: PaymentMethod.MBWAY,
    paidAt: new Date("2026-03-10T12:00:00.000Z"),
    reference: "MB-99",
    notes: null,
    recordedByUserId: "u1",
    createdAt: new Date("2026-03-10T12:01:00.000Z"),
    member: { id: "m1", fullName: "Ana Silva" },
    charge: {
      id: "c1",
      kind: PlanKind.TRAINING,
      period: "2026-03",
      amountCents: 3000,
      status: ChargeStatus.PARTIAL,
      dueDate: "2026-03-08",
      plan: { name: "Mensalidade Adultos" },
    },
    ...over,
  };
}

describe("PaymentsService", () => {
  const payments = { createQueryBuilder: vi.fn(), findOneBy: vi.fn() };
  const txPayments = {
    findOneBy: vi.fn(),
    delete: vi.fn(async () => ({ affected: 1 })),
    createQueryBuilder: vi.fn(),
  };
  const txCharges = { createQueryBuilder: vi.fn(), save: vi.fn(async (x) => x) };
  const manager = {
    getRepository: vi.fn((entity: unknown) =>
      entity === Charge ? txCharges : entity === Payment ? txPayments : undefined,
    ),
  };
  const dataSource = { transaction: vi.fn(async (cb: (m: unknown) => unknown) => cb(manager)) };
  const modules = { isEnabled: vi.fn() };
  const audit = { record: vi.fn() };
  let service: PaymentsService;

  beforeEach(() => {
    vi.clearAllMocks();
    payments.createQueryBuilder.mockReset();
    txPayments.createQueryBuilder.mockReset();
    txCharges.createQueryBuilder.mockReset();
    modules.isEnabled.mockImplementation(async (key: string) =>
      key === "payments" || key === "membership" || key === "email_reminders"
        ? true
        : false,
    );
    audit.record.mockResolvedValue(undefined);
    service = new PaymentsService(
      payments as never,
      dataSource as never,
      modules as never,
      audit as never,
    );
  });

  describe("list", () => {
    it("maps rows with member and charge plan name", async () => {
      const row = paymentRow();
      const qb = mockQb({ getManyAndCount: [[row], 1] });
      payments.createQueryBuilder.mockReturnValue(qb);

      const res = await service.list({ page: 1, limit: 25 });

      expect(res).toMatchObject({
        total: 1,
        page: 1,
        limit: 25,
        items: [
          {
            id: "pay-1",
            amountCents: 1500,
            method: PaymentMethod.MBWAY,
            member: { id: "m1", fullName: "Ana Silva" },
            charge: {
              id: "c1",
              kind: PlanKind.TRAINING,
              planName: "Mensalidade Adultos",
            },
          },
        ],
      });
      expect(qb.andWhere).toHaveBeenCalledWith("c.kind IN (:...kinds)", {
        kinds: [PlanKind.TRAINING, PlanKind.MEMBERSHIP],
      });
    });

    it("null member/charge when joins are missing", async () => {
      const row = paymentRow({ member: null, charge: null });
      payments.createQueryBuilder.mockReturnValue(mockQb({ getManyAndCount: [[row], 1] }));
      const res = await service.list({});
      expect(res.items[0].member).toBeNull();
      expect(res.items[0].charge).toBeNull();
    });

    it("403 when both billing modules are off", async () => {
      modules.isEnabled.mockResolvedValue(false);
      await expect(service.list({})).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("rejects invalid method filter", async () => {
      // Validation runs before createQueryBuilder.
      await expect(service.list({ method: "BITCOIN" })).rejects.toBeInstanceOf(BadRequestException);
    });

    it("rejects invalid from/to dates", async () => {
      await expect(service.list({ from: "03-2026" })).rejects.toThrow(/from/);
      await expect(service.list({ to: "2026/03/10" })).rejects.toThrow(/to/);
    });

    it("rejects invalid kind filter", async () => {
      // Kind is validated after the query builder is created (service order).
      payments.createQueryBuilder.mockReturnValue(mockQb({ getManyAndCount: [[], 0] }));
      await expect(service.list({ kind: "OTHER" })).rejects.toBeInstanceOf(BadRequestException);
    });

    it("filters by kind and asserts the matching module", async () => {
      const qb = mockQb({ getManyAndCount: [[], 0] });
      payments.createQueryBuilder.mockReturnValue(qb);
      modules.isEnabled.mockImplementation(async (key: string) => key === "payments");

      await service.list({ kind: PlanKind.TRAINING });

      expect(qb.andWhere).toHaveBeenCalledWith("c.kind = :kind", { kind: PlanKind.TRAINING });
    });

    it("applies chargeId, memberId, method, date range and search", async () => {
      const qb = mockQb({ getManyAndCount: [[], 0] });
      payments.createQueryBuilder.mockReturnValue(qb);

      await service.list({
        chargeId: "c1",
        memberId: "m1",
        method: PaymentMethod.TRANSFER,
        from: "2026-03-01",
        to: "2026-03-31",
        search: "Ana%",
      });

      expect(qb.andWhere).toHaveBeenCalledWith("p.chargeId = :chargeId", { chargeId: "c1" });
      expect(qb.andWhere).toHaveBeenCalledWith("p.memberId = :memberId", { memberId: "m1" });
      expect(qb.andWhere).toHaveBeenCalledWith("p.method = :method", {
        method: PaymentMethod.TRANSFER,
      });
      expect(qb.andWhere).toHaveBeenCalledWith("p.paidAt >= :from", {
        from: "2026-03-01T00:00:00.000Z",
      });
      expect(qb.andWhere).toHaveBeenCalledWith("p.paidAt < :to", {
        to: "2026-04-01T00:00:00.000Z",
      });
      expect(qb.andWhere).toHaveBeenCalledWith(
        `(m.fullName ILIKE :q ESCAPE '\\' OR p.reference ILIKE :q ESCAPE '\\')`,
        { q: "%Ana\\%%" },
      );
    });

    it("only includes kinds whose modules are enabled", async () => {
      modules.isEnabled.mockImplementation(async (key: string) => key === "membership");
      const qb = mockQb({ getManyAndCount: [[], 0] });
      payments.createQueryBuilder.mockReturnValue(qb);

      await service.list({});

      expect(qb.andWhere).toHaveBeenCalledWith("c.kind IN (:...kinds)", {
        kinds: [PlanKind.MEMBERSHIP],
      });
    });
  });

  describe("voidPayment", () => {
    const basePayment = {
      id: "pay-1",
      chargeId: "c1",
      memberId: "m1",
      amountCents: 1000,
      method: PaymentMethod.CASH,
    };

    beforeEach(() => {
      txPayments.findOneBy.mockResolvedValue({ ...basePayment });
    });

    it("voiding the only payment sets the charge back to PENDING", async () => {
      const charge = {
        id: "c1",
        memberId: "m1",
        amountCents: 3000,
        status: ChargeStatus.PARTIAL,
        kind: PlanKind.TRAINING,
      };
      txCharges.createQueryBuilder.mockReturnValue(mockQb({ getOne: charge }));
      txPayments.createQueryBuilder.mockReturnValue(mockQb({ getRawOne: { sum: "0" } }));

      const res = await service.voidPayment("pay-1", { id: "u1", role: "ADMIN" });

      expect(txPayments.delete).toHaveBeenCalledWith({ id: "pay-1" });
      expect(txCharges.save).toHaveBeenCalledWith(
        expect.objectContaining({ status: ChargeStatus.PENDING }),
      );
      expect(res.charge).toMatchObject({
        status: ChargeStatus.PENDING,
        paidCents: 0,
        remainingCents: 3000,
      });
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: "PAYMENT_VOIDED", entityId: "pay-1" }),
        manager,
      );
    });

    it("voiding one of several payments leaves the charge PARTIAL", async () => {
      const charge = {
        id: "c1",
        memberId: "m1",
        amountCents: 3000,
        status: ChargeStatus.PAID,
        kind: PlanKind.TRAINING,
      };
      txCharges.createQueryBuilder.mockReturnValue(mockQb({ getOne: charge }));
      txPayments.createQueryBuilder.mockReturnValue(mockQb({ getRawOne: { sum: "2000" } }));

      const res = await service.voidPayment("pay-1");

      expect(txPayments.delete).toHaveBeenCalledWith({ id: "pay-1" });
      expect(txCharges.save).toHaveBeenCalledWith(
        expect.objectContaining({ status: ChargeStatus.PARTIAL }),
      );
      expect(res.charge).toMatchObject({
        status: ChargeStatus.PARTIAL,
        paidCents: 2000,
        remainingCents: 1000,
      });
    });

    it("does not change status when the charge is WAIVED", async () => {
      const charge = {
        id: "c1",
        memberId: "m1",
        amountCents: 3000,
        status: ChargeStatus.WAIVED,
        kind: PlanKind.TRAINING,
      };
      txCharges.createQueryBuilder.mockReturnValue(mockQb({ getOne: charge }));
      txPayments.createQueryBuilder.mockReturnValue(mockQb({ getRawOne: { sum: "0" } }));

      const res = await service.voidPayment("pay-1");

      expect(txPayments.delete).toHaveBeenCalledWith({ id: "pay-1" });
      expect(txCharges.save).not.toHaveBeenCalled();
      expect(res.charge.status).toBe(ChargeStatus.WAIVED);
    });

    it("404 when payment is missing", async () => {
      txPayments.findOneBy.mockResolvedValue(null);
      await expect(service.voidPayment("missing")).rejects.toBeInstanceOf(NotFoundException);
    });

    it("404 when charge is missing after finding the payment", async () => {
      txCharges.createQueryBuilder.mockReturnValue(mockQb({ getOne: null }));
      await expect(service.voidPayment("pay-1")).rejects.toBeInstanceOf(NotFoundException);
    });

    it("404 when a concurrent void wins the race (payment gone on re-read under lock)", async () => {
      const charge = {
        id: "c1",
        memberId: "m1",
        amountCents: 3000,
        status: ChargeStatus.PARTIAL,
        kind: PlanKind.TRAINING,
      };
      const qb = mockQb({ getOne: charge });
      txCharges.createQueryBuilder.mockReturnValue(qb);
      txPayments.findOneBy
        .mockResolvedValueOnce({ ...basePayment })
        .mockResolvedValueOnce(null);

      await expect(service.voidPayment("pay-1")).rejects.toBeInstanceOf(NotFoundException);
      expect(qb.setLock).toHaveBeenCalledWith("pessimistic_write");
      expect(txPayments.findOneBy).toHaveBeenCalledTimes(2);
      expect(txPayments.delete).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it("403 when the charge kind module is disabled", async () => {
      modules.isEnabled.mockResolvedValue(false);
      txCharges.createQueryBuilder.mockReturnValue(
        mockQb({
          getOne: {
            id: "c1",
            amountCents: 3000,
            status: ChargeStatus.PENDING,
            kind: PlanKind.TRAINING,
          },
        }),
      );
      await expect(service.voidPayment("pay-1")).rejects.toBeInstanceOf(ForbiddenException);
    });
  });
});
