import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import {
  BillingCycle,
  Charge,
  ChargeStatus,
  Payment,
  PaymentMethod,
  PlanKind,
} from "@vh/database";
import { ChargesService, EXPORT_MAX_ROWS } from "./charges.service";
import { PaymentsService } from "../payments/payments.service";
import { mockQb } from "../testing/query-builder.mock";

const trainingPlan = {
  id: "plan-t",
  name: "Mensalidade Adultos",
  kind: PlanKind.TRAINING,
  billingCycle: BillingCycle.MONTHLY,
  amountCents: 3000,
  dueDay: 8,
  active: true,
};

function makeCharge(over: Record<string, unknown> = {}) {
  return {
    id: "c1",
    memberId: "m1",
    planId: "plan-t",
    kind: PlanKind.TRAINING,
    period: "2026-03",
    amountCents: 3000,
    dueDate: "2999-03-08",
    status: ChargeStatus.PENDING,
    waivedReason: null,
    member: {
      id: "m1",
      fullName: "Ana Silva",
      email: "ana@example.com",
      phone: "912345678",
      guardianPhone: null,
      memberNumber: null,
    },
    plan: { id: "plan-t", name: "Mensalidade Adultos", kind: PlanKind.TRAINING },
    ...over,
  };
}

describe("ChargesService", () => {
  const charges = { create: vi.fn((x) => x), findOneBy: vi.fn(), save: vi.fn(), createQueryBuilder: vi.fn() };
  const members = { createQueryBuilder: vi.fn() };
  const plans = { find: vi.fn() };
  const payments = { createQueryBuilder: vi.fn() };
  const txCharges = { createQueryBuilder: vi.fn(), save: vi.fn(async (x) => x) };
  const txPayments = {
    createQueryBuilder: vi.fn(),
    create: vi.fn((x) => ({ id: "pay-1", ...x })),
    save: vi.fn(async (x) => x),
  };
  const manager = {
    getRepository: vi.fn((entity: unknown) =>
      entity === Charge ? txCharges : entity === Payment ? txPayments : undefined,
    ),
    createQueryBuilder: vi.fn(),
  };
  const dataSource = { transaction: vi.fn(async (cb: (m: unknown) => unknown) => cb(manager)) };
  const modules = { isEnabled: vi.fn() };
  const audit = { record: vi.fn() };
  const queue = { add: vi.fn() };
  let service: ChargesService;

  beforeEach(() => {
    vi.clearAllMocks();
    // clearAllMocks keeps queued *Once values; reset them so tests stay independent.
    for (const fn of [
      charges.createQueryBuilder,
      payments.createQueryBuilder,
      manager.createQueryBuilder,
      txCharges.createQueryBuilder,
      txPayments.createQueryBuilder,
    ]) {
      fn.mockReset();
    }
    audit.record.mockResolvedValue(undefined);
    modules.isEnabled.mockResolvedValue(true);
    charges.create.mockImplementation((x) => x);
    service = new ChargesService(
      charges as never,
      members as never,
      plans as never,
      payments as never,
      dataSource as never,
      modules as never,
      audit as never,
      queue as never,
    );
  });

  describe("generate", () => {
    const monthlyMembers = [
      { id: "m1", trainingPlanId: "plan-t" },
      { id: "m2", trainingPlanId: "plan-t" },
    ];

    it("is idempotent: a second run inserts nothing (ON CONFLICT DO NOTHING)", async () => {
      members.createQueryBuilder.mockReturnValue(mockQb({ getMany: monthlyMembers }));
      plans.find.mockResolvedValue([trainingPlan]);
      const first = mockQb({ execute: { raw: [{ id: "a" }, { id: "b" }] } });
      const second = mockQb({ execute: { raw: [] } });
      manager.createQueryBuilder.mockReturnValueOnce(first).mockReturnValueOnce(second);

      const r1 = await service.generate({ period: "2026-03", kind: PlanKind.TRAINING }, { id: "u1", role: "ADMIN" });
      const r2 = await service.generate({ period: "2026-03", kind: PlanKind.TRAINING });

      expect(r1).toEqual({ period: "2026-03", kind: PlanKind.TRAINING, created: 2, skipped: 0 });
      expect(r2).toEqual({ period: "2026-03", kind: PlanKind.TRAINING, created: 0, skipped: 2 });
      expect(first.orIgnore).toHaveBeenCalled();
      const values = first.values.mock.calls[0][0];
      expect(values).toHaveLength(2);
      expect(values[0]).toMatchObject({
        memberId: "m1",
        planId: "plan-t",
        kind: PlanKind.TRAINING,
        period: "2026-03",
        amountCents: 3000,
        dueDate: "2026-03-08",
        status: ChargeStatus.PENDING,
      });
      // Audit written through the transaction's manager (atomic with the inserts).
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "CHARGES_GENERATED",
          actorUserId: "u1",
          metadata: expect.objectContaining({ created: 2, skipped: 0 }),
        }),
        manager,
      );
    });

    it("an audit failure fails the whole generate (inserts roll back with it)", async () => {
      members.createQueryBuilder.mockReturnValue(mockQb({ getMany: monthlyMembers }));
      plans.find.mockResolvedValue([trainingPlan]);
      manager.createQueryBuilder.mockReturnValue(mockQb({ execute: { raw: [{ id: "a" }] } }));
      audit.record.mockRejectedValueOnce(new Error("audit insert failed"));
      await expect(
        service.generate({ period: "2026-03", kind: PlanKind.TRAINING }),
      ).rejects.toThrow("audit insert failed");
      expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    });

    it("skips members whose plan cycle does not match the period", async () => {
      members.createQueryBuilder.mockReturnValue(mockQb({ getMany: monthlyMembers }));
      plans.find.mockResolvedValue([{ ...trainingPlan, billingCycle: BillingCycle.ANNUAL }]);
      const result = await service.generate({ period: "2026-03", kind: PlanKind.TRAINING });
      // No candidate rows → skipped counts rows not created (0), insert never runs.
      expect(result).toMatchObject({ created: 0, skipped: 0 });
      expect(manager.createQueryBuilder).not.toHaveBeenCalled();
    });

    it("rejects an invalid period with 400", async () => {
      await expect(
        service.generate({ period: "2026-13", kind: PlanKind.TRAINING }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("403 when the module of the kind is disabled", async () => {
      modules.isEnabled.mockResolvedValue(false);
      await expect(
        service.generate({ period: "2026-03", kind: PlanKind.TRAINING }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe("list", () => {
    it("computes paidCents, remainingCents, isOverdue and the WhatsApp link", async () => {
      const overdue = makeCharge({ id: "c-over", dueDate: "2000-01-08", status: ChargeStatus.PARTIAL });
      const paid = makeCharge({ id: "c-paid", dueDate: "2000-01-08", status: ChargeStatus.PAID });
      const future = makeCharge({ id: "c-future", dueDate: "2999-01-08" });
      charges.createQueryBuilder.mockReturnValue(
        mockQb({ getManyAndCount: [[overdue, paid, future], 3] }),
      );
      payments.createQueryBuilder.mockReturnValue(
        mockQb({
          getRawMany: [
            { chargeId: "c-over", sum: "1000" },
            { chargeId: "c-paid", sum: "3000" },
          ],
        }),
      );

      const res = await service.list({ page: "1", limit: "10" });
      expect(res).toMatchObject({ total: 3, page: 1, limit: 10 });
      const [o, p, f] = res.items;
      expect(o).toMatchObject({ paidCents: 1000, remainingCents: 2000, isOverdue: true });
      expect(o.whatsappUrl).toMatch(/^https:\/\/wa\.me\/351912345678\?text=/);
      expect(decodeURIComponent(o.whatsappUrl as string)).toContain("em atraso");
      expect(p).toMatchObject({ paidCents: 3000, remainingCents: 0, isOverdue: false, whatsappUrl: null });
      expect(f).toMatchObject({ paidCents: 0, remainingCents: 3000, isOverdue: false });
      expect(f.whatsappUrl).not.toBeNull();
      expect(o.member).toMatchObject({ fullName: "Ana Silva" });
      expect(o.plan).toMatchObject({ name: "Mensalidade Adultos" });
    });

    it("applies the overdueOnly filter", async () => {
      const qb = mockQb({ getManyAndCount: [[], 0] });
      charges.createQueryBuilder.mockReturnValue(qb);
      await service.list({ overdueOnly: "true" });
      const clauses = qb.andWhere.mock.calls.map((c) => c[0]);
      expect(clauses).toContain("c.dueDate < :today");
    });

    it("rejects an invalid status filter", async () => {
      charges.createQueryBuilder.mockReturnValue(mockQb());
      await expect(service.list({ status: "BOGUS" })).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe("recordPayment", () => {
    function lock(charge: unknown, alreadyPaid: number) {
      txCharges.createQueryBuilder.mockReturnValue(mockQb({ getOne: charge }));
      txPayments.createQueryBuilder.mockReturnValue(mockQb({ getRawOne: { sum: String(alreadyPaid) } }));
    }

    it("records a partial payment → PARTIAL, using a pessimistic write lock", async () => {
      const charge = makeCharge();
      const qb = mockQb({ getOne: charge });
      txCharges.createQueryBuilder.mockReturnValue(qb);
      txPayments.createQueryBuilder.mockReturnValue(mockQb({ getRawOne: { sum: "0" } }));

      const res = await service.recordPayment(
        "c1",
        { method: PaymentMethod.CASH, amountCents: 1000 },
        { id: "u1", role: "ADMIN" },
      );
      expect(qb.setLock).toHaveBeenCalledWith("pessimistic_write");
      expect(res.charge).toMatchObject({ status: ChargeStatus.PARTIAL, paidCents: 1000, remainingCents: 2000 });
      expect(txPayments.save).toHaveBeenCalledWith(
        expect.objectContaining({ amountCents: 1000, chargeId: "c1", memberId: "m1", recordedByUserId: "u1" }),
      );
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: "PAYMENT_RECORDED", entityType: "Payment" }),
        manager,
      );
    });

    it("always persists Charge.memberId even when the client omits memberId", async () => {
      lock(makeCharge({ memberId: "m-charge" }), 0);
      await service.recordPayment("c1", { method: PaymentMethod.CASH, amountCents: 500 });
      expect(txPayments.save).toHaveBeenCalledWith(
        expect.objectContaining({ memberId: "m-charge", chargeId: "c1" }),
      );
    });

    it("accepts a matching client memberId and still stores the charge's memberId", async () => {
      lock(makeCharge({ memberId: "m1" }), 0);
      await service.recordPayment("c1", {
        method: PaymentMethod.TRANSFER,
        amountCents: 500,
        memberId: "m1",
      });
      expect(txPayments.save).toHaveBeenCalledWith(expect.objectContaining({ memberId: "m1" }));
    });

    it("rejects a client memberId that differs from the charge with 400", async () => {
      lock(makeCharge({ memberId: "m1" }), 0);
      await expect(
        service.recordPayment("c1", {
          method: PaymentMethod.CASH,
          amountCents: 500,
          memberId: "m-other",
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(txPayments.save).not.toHaveBeenCalled();
    });

    it("an audit failure fails the payment (same transaction) and queues no receipt", async () => {
      lock(makeCharge(), 0);
      audit.record.mockRejectedValueOnce(new Error("audit insert failed"));
      await expect(
        service.recordPayment("c1", { method: PaymentMethod.CASH, amountCents: 1000 }),
      ).rejects.toThrow("audit insert failed");
      // The audit write happened inside the transaction callback, before commit.
      expect(audit.record.mock.calls[0][1]).toBe(manager);
      expect(queue.add).not.toHaveBeenCalled();
    });

    it("rejects a paidAt more than a day in the future with 400", async () => {
      lock(makeCharge(), 0);
      const nextWeek = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
      await expect(
        service.recordPayment("c1", { method: PaymentMethod.CASH, paidAt: nextWeek }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(txPayments.save).not.toHaveBeenCalled();
    });

    it("accepts a paidAt within the next day (timezone slack) and in the past", async () => {
      lock(makeCharge(), 0);
      const inOneHour = new Date(Date.now() + 3600 * 1000).toISOString();
      await expect(
        service.recordPayment("c1", { method: PaymentMethod.CASH, amountCents: 100, paidAt: inOneHour }),
      ).resolves.toBeDefined();
      lock(makeCharge(), 0);
      await expect(
        service.recordPayment("c1", { method: PaymentMethod.CASH, amountCents: 100, paidAt: "2026-01-05" }),
      ).resolves.toBeDefined();
    });

    it("defaults to the remaining amount and settles the charge → PAID", async () => {
      lock(makeCharge({ status: ChargeStatus.PARTIAL }), 1000);
      const res = await service.recordPayment("c1", { method: PaymentMethod.MBWAY });
      expect(txPayments.save).toHaveBeenCalledWith(expect.objectContaining({ amountCents: 2000 }));
      expect(res.charge).toMatchObject({ status: ChargeStatus.PAID, paidCents: 3000, remainingCents: 0 });
    });

    it("rejects overpayment with 400", async () => {
      lock(makeCharge(), 0);
      await expect(
        service.recordPayment("c1", { method: PaymentMethod.CASH, amountCents: 3001 }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(txPayments.save).not.toHaveBeenCalled();
    });

    it.each([ChargeStatus.PAID, ChargeStatus.WAIVED])("409 when the charge is %s", async (status) => {
      lock(makeCharge({ status }), 0);
      await expect(
        service.recordPayment("c1", { method: PaymentMethod.CASH }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it("404 when the charge does not exist", async () => {
      lock(null, 0);
      await expect(
        service.recordPayment("nope", { method: PaymentMethod.CASH }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it("enqueues a receipt only when email_reminders is enabled", async () => {
      lock(makeCharge(), 0);
      await service.recordPayment("c1", { method: PaymentMethod.CASH, amountCents: 500 });
      expect(queue.add).toHaveBeenCalledWith(
        "receipt",
        { type: "RECEIPT", chargeId: "c1", paymentId: "pay-1" },
        expect.objectContaining({ jobId: "RECEIPT-pay-1" }),
      );

      queue.add.mockClear();
      modules.isEnabled.mockImplementation(async (key: string) => key !== "email_reminders");
      lock(makeCharge(), 0);
      await service.recordPayment("c1", { method: PaymentMethod.CASH, amountCents: 500 });
      expect(queue.add).not.toHaveBeenCalled();
    });

    it("does not fail the payment when the queue is unavailable", async () => {
      lock(makeCharge(), 0);
      queue.add.mockRejectedValueOnce(new Error("redis down"));
      await expect(
        service.recordPayment("c1", { method: PaymentMethod.CASH, amountCents: 500 }),
      ).resolves.toBeDefined();
    });
  });

  describe("waive", () => {
    function lockForWaive(charge: unknown, paid: number) {
      const qb = mockQb({ getOne: charge });
      txCharges.createQueryBuilder.mockReturnValue(qb);
      txPayments.createQueryBuilder.mockReturnValue(mockQb({ getRawOne: { sum: String(paid) } }));
      return qb;
    }

    it("waives a charge without payments under a FOR UPDATE lock, auditing in the transaction", async () => {
      const qb = lockForWaive(makeCharge(), 0);
      const res = await service.waive("c1", { waivedReason: "Bolsa" }, { id: "u1" });
      expect(qb.setLock).toHaveBeenCalledWith("pessimistic_write");
      expect(res).toMatchObject({ status: ChargeStatus.WAIVED, waivedReason: "Bolsa" });
      expect(txCharges.save).toHaveBeenCalledWith(expect.objectContaining({ status: ChargeStatus.WAIVED }));
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: "CHARGE_WAIVED" }),
        manager,
      );
      // The non-transactional repository is never used for the update.
      expect(charges.save).not.toHaveBeenCalled();
    });

    it("409 when payments exist (counted under the lock)", async () => {
      lockForWaive(makeCharge({ status: ChargeStatus.PARTIAL }), 500);
      await expect(
        service.waive("c1", { waivedReason: "Bolsa" }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(txCharges.save).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it("409 when the charge is already PAID", async () => {
      lockForWaive(makeCharge({ status: ChargeStatus.PAID }), 0);
      await expect(
        service.waive("c1", { waivedReason: "Bolsa" }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(txCharges.save).not.toHaveBeenCalled();
    });

    it("404 when the charge does not exist", async () => {
      lockForWaive(null, 0);
      await expect(
        service.waive("nope", { waivedReason: "Bolsa" }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe("exportCharges", () => {
    beforeEach(() => {
      charges.createQueryBuilder.mockReturnValue(
        mockQb({ getMany: [makeCharge({ dueDate: "2000-01-08" })] }),
      );
      payments.createQueryBuilder.mockReturnValue(mockQb({ getRawMany: [] }));
    });

    it("CSV: UTF-8 BOM, semicolons, unpaid by default, audit trail", async () => {
      const qb = mockQb({ getMany: [makeCharge({ dueDate: "2000-01-08" })] });
      charges.createQueryBuilder.mockReturnValue(qb);
      const file = await service.exportCharges({ format: "csv" }, { id: "u1" });
      expect([...file.buffer.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
      const text = file.buffer.toString("utf8");
      expect(text).toContain("Nome;Nº sócio;Email");
      expect(text).toContain("Ana Silva");
      expect(text).toContain("30,00");
      expect(file.contentType).toContain("text/csv");
      expect(file.filename).toMatch(/\.csv$/);
      expect(qb.andWhere).toHaveBeenCalledWith("c.status IN (:...statuses)", {
        statuses: [ChargeStatus.PENDING, ChargeStatus.PARTIAL],
      });
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: "CHARGES_EXPORTED", metadata: expect.objectContaining({ format: "csv", count: 1 }) }),
      );
    });

    it("PDF: buffer starts with %PDF-", async () => {
      const file = await service.exportCharges({ format: "pdf" });
      expect(file.buffer.subarray(0, 5).toString("latin1")).toBe("%PDF-");
      expect(file.contentType).toBe("application/pdf");
    });

    it("rejects unknown formats", async () => {
      await expect(service.exportCharges({ format: "xls" })).rejects.toBeInstanceOf(BadRequestException);
    });

    it("reports truncated=false below the cap (fetches cap + 1 to detect it)", async () => {
      const qb = mockQb({ getMany: [makeCharge({ dueDate: "2000-01-08" })] });
      charges.createQueryBuilder.mockReturnValue(qb);
      const file = await service.exportCharges({ format: "csv" });
      expect(qb.take).toHaveBeenCalledWith(EXPORT_MAX_ROWS + 1);
      expect(file.truncated).toBe(false);
    });

    it("caps the export at EXPORT_MAX_ROWS and reports truncated=true", async () => {
      const many = Array.from({ length: EXPORT_MAX_ROWS + 1 }, (_, i) =>
        makeCharge({ id: `c${i}`, dueDate: "2000-01-08" }),
      );
      charges.createQueryBuilder.mockReturnValue(mockQb({ getMany: many }));
      const file = await service.exportCharges({ format: "csv" });
      expect(file.truncated).toBe(true);
      // header + EXPORT_MAX_ROWS data lines (trailing CRLF → final empty element)
      expect(file.buffer.toString("utf8").split("\r\n").length).toBe(EXPORT_MAX_ROWS + 2);
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "CHARGES_EXPORTED",
          metadata: expect.objectContaining({ count: EXPORT_MAX_ROWS, truncated: true }),
        }),
      );
    });
  });

  describe("summary", () => {
    it("aggregates totals from grouped rows", async () => {
      charges.createQueryBuilder.mockReturnValue(
        mockQb({
          getRawMany: [
            { status: "PENDING", count: "2", amountCents: "6000", paidCents: "0", overdueCount: "1", overdueCents: "3000" },
            { status: "PARTIAL", count: "1", amountCents: "3000", paidCents: "1000", overdueCount: "0", overdueCents: "0" },
            { status: "PAID", count: "1", amountCents: "3000", paidCents: "3000", overdueCount: "0", overdueCents: "0" },
          ],
        }),
      );
      const res = await service.summary({ period: "2026-03" });
      expect(res.totals).toEqual({
        count: 4,
        amountCents: 12000,
        paidCents: 4000,
        outstandingCents: 8000,
        overdueCount: 1,
        overdueCents: 3000,
      });
      expect(res.byStatus.WAIVED).toEqual({ count: 0, amountCents: 0, paidCents: 0 });
    });
  });
});

describe("PaymentsService.voidPayment", () => {
  const paymentRow = { id: "pay-1", chargeId: "c1", memberId: "m1", amountCents: 1000, method: PaymentMethod.CASH };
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
    modules.isEnabled.mockResolvedValue(true);
    txPayments.findOneBy.mockResolvedValue({ ...paymentRow });
    service = new PaymentsService({} as never, dataSource as never, modules as never, audit as never);
  });

  it("voiding the only payment sets the charge back to PENDING", async () => {
    const charge = makeCharge({ status: ChargeStatus.PARTIAL });
    txCharges.createQueryBuilder.mockReturnValue(mockQb({ getOne: charge }));
    txPayments.createQueryBuilder.mockReturnValue(mockQb({ getRawOne: { sum: "0" } }));
    const res = await service.voidPayment("pay-1", { id: "u1", role: "ADMIN" });
    expect(res.charge).toMatchObject({ status: ChargeStatus.PENDING, paidCents: 0, remainingCents: 3000 });
    expect(txPayments.delete).toHaveBeenCalledWith({ id: "pay-1" });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "PAYMENT_VOIDED", entityId: "pay-1" }),
      manager,
    );
  });

  it("re-reads the payment under the charge lock: a concurrent void that won makes this one a 404", async () => {
    const charge = makeCharge({ status: ChargeStatus.PARTIAL });
    const qb = mockQb({ getOne: charge });
    txCharges.createQueryBuilder.mockReturnValue(qb);
    // 1st read (to find the charge) sees it; the re-read after the lock does not.
    txPayments.findOneBy.mockResolvedValueOnce({ ...paymentRow }).mockResolvedValueOnce(null);
    await expect(service.voidPayment("pay-1")).rejects.toBeInstanceOf(NotFoundException);
    expect(qb.setLock).toHaveBeenCalledWith("pessimistic_write");
    expect(txPayments.findOneBy).toHaveBeenCalledTimes(2);
    expect(txPayments.delete).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it("an audit failure fails the void (delete rolls back with it)", async () => {
    txCharges.createQueryBuilder.mockReturnValue(mockQb({ getOne: makeCharge() }));
    txPayments.createQueryBuilder.mockReturnValue(mockQb({ getRawOne: { sum: "0" } }));
    audit.record.mockRejectedValueOnce(new Error("audit insert failed"));
    await expect(service.voidPayment("pay-1")).rejects.toThrow("audit insert failed");
    expect(audit.record.mock.calls[0][1]).toBe(manager);
  });

  it("voiding one of several payments leaves the charge PARTIAL", async () => {
    const charge = makeCharge({ status: ChargeStatus.PAID });
    txCharges.createQueryBuilder.mockReturnValue(mockQb({ getOne: charge }));
    txPayments.createQueryBuilder.mockReturnValue(mockQb({ getRawOne: { sum: "2000" } }));
    const res = await service.voidPayment("pay-1");
    expect(res.charge).toMatchObject({ status: ChargeStatus.PARTIAL, paidCents: 2000, remainingCents: 1000 });
  });

  it("404 when the payment does not exist", async () => {
    txPayments.findOneBy.mockResolvedValue(null);
    await expect(service.voidPayment("nope")).rejects.toBeInstanceOf(NotFoundException);
    expect(audit.record).not.toHaveBeenCalled();
  });
});
