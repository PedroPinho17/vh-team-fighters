import { beforeEach, describe, expect, it, vi } from "vitest";
import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import {
  Charge,
  ChargeStatus,
  Payment,
  PaymentMethod,
  ChargeKind,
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
      kind: ChargeKind.MONTHLY,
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
    save: vi.fn(async (x) => x),
    createQueryBuilder: vi.fn(),
  };
  const txCharges = { createQueryBuilder: vi.fn(), save: vi.fn(async (x) => x) };
  const queue = { add: vi.fn() };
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
    queue.add.mockReset();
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
      queue as never,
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
              kind: ChargeKind.MONTHLY,
              planName: "Mensalidade Adultos",
            },
          },
        ],
      });
      expect(qb.andWhere).toHaveBeenCalledWith("c.kind IN (:...kinds)", {
        kinds: [ChargeKind.REGISTRATION, ChargeKind.MONTHLY, ChargeKind.MEMBERSHIP],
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

    it("rejects invalid kind filter before creating the query builder", async () => {
      await expect(service.list({ kind: "OTHER" })).rejects.toBeInstanceOf(BadRequestException);
      expect(payments.createQueryBuilder).not.toHaveBeenCalled();
    });

    it("filters by kind and asserts the matching module", async () => {
      const qb = mockQb({ getManyAndCount: [[], 0] });
      payments.createQueryBuilder.mockReturnValue(qb);
      modules.isEnabled.mockImplementation(async (key: string) => key === "payments");

      await service.list({ kind: PlanKind.TRAINING });

      expect(qb.andWhere).toHaveBeenCalledWith("c.kind = :kind", { kind: ChargeKind.MONTHLY });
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
        kinds: [ChargeKind.MEMBERSHIP],
      });
    });
  });

  describe("updatePayment", () => {
    const basePayment = () => ({
      id: "pay-1",
      chargeId: "c1",
      memberId: "m1",
      amountCents: 1000,
      method: PaymentMethod.CASH,
      paidAt: new Date("2026-03-10T12:00:00.000Z"),
      reference: null,
      notes: null,
    });
    const makeCharge = (over: Record<string, unknown> = {}) => ({
      id: "c1",
      memberId: "m1",
      amountCents: 3000,
      status: ChargeStatus.PARTIAL,
      kind: ChargeKind.MONTHLY,
      ...over,
    });

    /** `others` = sum of the charge's other payments (excluding this one). */
    function setup(charge: unknown, others: number) {
      const qb = mockQb({ getOne: charge });
      txCharges.createQueryBuilder.mockReturnValue(qb);
      const sumQb = mockQb({ getRawOne: { sum: String(others) } });
      txPayments.createQueryBuilder.mockReturnValue(sumQb);
      txPayments.findOneBy.mockImplementation(async () => basePayment());
      return { lockQb: qb, sumQb };
    }

    it("amount change recalculates the charge status in the same transaction (PARTIAL → PAID)", async () => {
      const { lockQb, sumQb } = setup(makeCharge(), 2000);
      const res = await service.updatePayment(
        "pay-1",
        { amountCents: 1000 },
        { id: "u1", role: "ADMIN" },
      );
      expect(lockQb.setLock).toHaveBeenCalledWith("pessimistic_write");
      // The sum excludes the edited payment (others + new amount).
      expect(sumQb.andWhere).toHaveBeenCalledWith("p.id <> :id", { id: "pay-1" });
      expect(res.charge).toMatchObject({ status: ChargeStatus.PAID, paidCents: 3000, remainingCents: 0 });
      expect(txCharges.save).toHaveBeenCalledWith(
        expect.objectContaining({ status: ChargeStatus.PAID }),
      );
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "PAYMENT_UPDATED",
          entityId: "pay-1",
          actorUserId: "u1",
          metadata: expect.objectContaining({ chargeId: "c1", memberId: "m1", chargeStatus: ChargeStatus.PAID }),
        }),
        manager,
      );
    });

    it("lowering the amount of a PAID charge's payment moves it back to PARTIAL", async () => {
      setup(makeCharge({ status: ChargeStatus.PAID }), 2000);
      const res = await service.updatePayment("pay-1", { amountCents: 500 });
      expect(res.charge).toMatchObject({ status: ChargeStatus.PARTIAL, paidCents: 2500, remainingCents: 500 });
      expect(txCharges.save).toHaveBeenCalledWith(
        expect.objectContaining({ status: ChargeStatus.PARTIAL }),
      );
    });

    it("method / paidAt only: payment saved, charge status untouched and not re-saved", async () => {
      setup(makeCharge(), 500);
      const res = await service.updatePayment("pay-1", {
        method: PaymentMethod.CARD,
        paidAt: "2026-03-05T10:00:00.000Z",
      });
      expect(txPayments.save).toHaveBeenCalledWith(
        expect.objectContaining({ method: PaymentMethod.CARD, amountCents: 1000 }),
      );
      expect(res.payment.paidAt).toEqual(new Date("2026-03-05T10:00:00.000Z"));
      expect(txCharges.save).not.toHaveBeenCalled();
      expect(res.charge.status).toBe(ChargeStatus.PARTIAL);
      // Amount unchanged → no receipt side effect.
      expect(queue.add).not.toHaveBeenCalled();
    });

    it("keeps Payment.memberId equal to Charge.memberId", async () => {
      setup(makeCharge({ memberId: "m-charge" }), 0);
      txPayments.findOneBy.mockImplementation(async () => ({ ...basePayment(), memberId: "m-stale" }));
      await service.updatePayment("pay-1", { method: PaymentMethod.TRANSFER });
      expect(txPayments.save).toHaveBeenCalledWith(expect.objectContaining({ memberId: "m-charge" }));
    });

    it("a WAIVED charge keeps its status (as voidPayment does)", async () => {
      setup(makeCharge({ status: ChargeStatus.WAIVED }), 0);
      const res = await service.updatePayment("pay-1", { amountCents: 500 });
      expect(txCharges.save).not.toHaveBeenCalled();
      expect(res.charge.status).toBe(ChargeStatus.WAIVED);
    });

    it("400 when others + new amount exceeds the charge amount", async () => {
      setup(makeCharge(), 2500);
      await expect(service.updatePayment("pay-1", { amountCents: 600 })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(txPayments.save).not.toHaveBeenCalled();
      expect(txCharges.save).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
      expect(queue.add).not.toHaveBeenCalled();
    });

    it("400 with nothing to change; 400 for a paidAt in the future / invalid (before the transaction)", async () => {
      await expect(service.updatePayment("pay-1", {})).rejects.toBeInstanceOf(BadRequestException);
      const nextWeek = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
      await expect(service.updatePayment("pay-1", { paidAt: nextWeek })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(service.updatePayment("pay-1", { paidAt: "x" })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });

    it("404 when the payment does not exist", async () => {
      txPayments.findOneBy.mockResolvedValue(null);
      await expect(service.updatePayment("nope", { amountCents: 1 })).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(audit.record).not.toHaveBeenCalled();
    });

    it("404 when the charge is missing", async () => {
      txPayments.findOneBy.mockImplementation(async () => basePayment());
      txCharges.createQueryBuilder.mockReturnValue(mockQb({ getOne: null }));
      await expect(service.updatePayment("pay-1", { amountCents: 1 })).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it("404 when a concurrent void wins the race (payment gone on re-read under the lock)", async () => {
      setup(makeCharge(), 0);
      txPayments.findOneBy.mockReset();
      txPayments.findOneBy.mockResolvedValueOnce(basePayment()).mockResolvedValueOnce(null);
      await expect(service.updatePayment("pay-1", { amountCents: 500 })).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(txPayments.findOneBy).toHaveBeenCalledTimes(2);
      expect(txPayments.save).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it("403 when the charge kind module is disabled", async () => {
      modules.isEnabled.mockResolvedValue(false);
      setup(makeCharge(), 0);
      await expect(service.updatePayment("pay-1", { amountCents: 500 })).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(txPayments.save).not.toHaveBeenCalled();
    });

    it("an audit failure fails the edit (same transaction) and queues no receipt", async () => {
      setup(makeCharge(), 0);
      audit.record.mockRejectedValueOnce(new Error("audit insert failed"));
      await expect(service.updatePayment("pay-1", { amountCents: 500 })).rejects.toThrow(
        "audit insert failed",
      );
      expect(audit.record.mock.calls[0][1]).toBe(manager);
      expect(queue.add).not.toHaveBeenCalled();
    });

    it("enqueues the receipt only AFTER commit, and only when the amount changed", async () => {
      setup(makeCharge(), 0);
      let transactionDone = false;
      dataSource.transaction.mockImplementationOnce(async (cb: (m: unknown) => unknown) => {
        const out = await cb(manager);
        transactionDone = true;
        return out;
      });
      queue.add.mockImplementation(async () => {
        expect(transactionDone).toBe(true);
        return undefined;
      });
      await service.updatePayment("pay-1", { amountCents: 800 });
      expect(queue.add).toHaveBeenCalledWith(
        "receipt",
        { type: "RECEIPT", chargeId: "c1", paymentId: "pay-1" },
        expect.objectContaining({ jobId: "RECEIPT-pay-1" }),
      );
    });

    it("skips the receipt when email_reminders is off, and survives a queue failure", async () => {
      setup(makeCharge(), 0);
      modules.isEnabled.mockImplementation(async (key: string) => key !== "email_reminders");
      await service.updatePayment("pay-1", { amountCents: 800 });
      expect(queue.add).not.toHaveBeenCalled();

      modules.isEnabled.mockResolvedValue(true);
      queue.add.mockRejectedValueOnce(new Error("redis down"));
      await expect(service.updatePayment("pay-1", { amountCents: 700 })).resolves.toMatchObject({
        payment: expect.objectContaining({ amountCents: 700 }),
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
        kind: ChargeKind.MONTHLY,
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
        kind: ChargeKind.MONTHLY,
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
        kind: ChargeKind.MONTHLY,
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
        kind: ChargeKind.MONTHLY,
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
            kind: ChargeKind.MONTHLY,
          },
        }),
      );
      await expect(service.voidPayment("pay-1")).rejects.toBeInstanceOf(ForbiddenException);
    });
  });
});
