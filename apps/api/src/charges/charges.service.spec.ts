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
  ChargeKind,
  ChargeStatus,
  ChargeWaiverReason,
  Member,
  Payment,
  PaymentMethod,
  Plan,
  PlanKind,
} from "@vh/database";
import { DELETE_CHARGE_CONFLICT, ChargesService, EXPORT_MAX_ROWS } from "./charges.service";
import { PaymentsService } from "../payments/payments.service";
import { mockQb } from "../testing/query-builder.mock";

function makeCharge(over: Record<string, unknown> = {}) {
  return {
    id: "c1",
    memberId: "m1",
    planId: "plan-t",
    kind: ChargeKind.MONTHLY,
    period: "2026-03",
    suggestedAmountCents: 3000,
    amountCents: 3000,
    amountOverridden: false,
    overrideReason: null,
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
      photoKey: "members/ana.jpg",
    },
    plan: { id: "plan-t", name: "Mensalidade Adultos", kind: PlanKind.TRAINING },
    ...over,
  };
}

describe("ChargesService", () => {
  const charges = {
    create: vi.fn((x) => x),
    findOneBy: vi.fn(),
    find: vi.fn(async () => []),
    save: vi.fn(),
    createQueryBuilder: vi.fn(),
  };
  const members = { createQueryBuilder: vi.fn() };
  const plans = { find: vi.fn() };
  const payments = { createQueryBuilder: vi.fn() };
  const txCharges = {
    createQueryBuilder: vi.fn(),
    save: vi.fn(async (x) => x),
    create: vi.fn((x) => ({ id: "c-new", ...x })),
    delete: vi.fn(async () => ({ affected: 1 })),
    update: vi.fn(async () => undefined),
    findOneByOrFail: vi.fn(),
  };
  const txPayments = {
    createQueryBuilder: vi.fn(),
    create: vi.fn((x) => ({ id: "pay-1", ...x })),
    save: vi.fn(async (x) => x),
    count: vi.fn(async () => 0),
  };
  const txMembers = { findOneBy: vi.fn() };
  const txPlans = { findOneBy: vi.fn() };
  const manager = {
    getRepository: vi.fn((entity: unknown) =>
      entity === Charge
        ? txCharges
        : entity === Payment
          ? txPayments
          : entity === Member
            ? txMembers
            : entity === Plan
              ? txPlans
              : undefined,
    ),
    createQueryBuilder: vi.fn(),
  };
  const dataSource = {
    transaction: vi.fn(async (cb: (m: unknown) => unknown) => cb(manager)),
    query: vi.fn(async (..._args: unknown[]): Promise<unknown[]> => []),
  };
  const modules = { isEnabled: vi.fn() };
  const audit = { record: vi.fn() };
  const automation = {
    ensureAllMonthlyCharges: vi.fn(),
    getSettings: vi.fn(async () => ({
      graceDaysBeforeOverdue: 0,
      paymentInstructions: null,
    })),
  };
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
    txPayments.count.mockResolvedValue(0);
    txMembers.findOneBy.mockReset();
    txPlans.findOneBy.mockReset();
    charges.create.mockImplementation((x) => x);
    service = new ChargesService(
      charges as never,
      members as never,
      plans as never,
      payments as never,
      dataSource as never,
      modules as never,
      audit as never,
      automation as never,
      queue as never,
    );
  });

  describe("generate", () => {
    const monthlyMembers = [
      { id: "m1", membershipPlanId: "plan-m", isMember: true },
      { id: "m2", membershipPlanId: "plan-m", isMember: true },
    ];

    it("delegates TRAINING generate to monthly automation", async () => {
      automation.ensureAllMonthlyCharges.mockResolvedValue({
        period: "2026-03",
        created: 2,
        skipped: 1,
        failed: 0,
      });
      const result = await service.generate(
        { period: "2026-03", kind: PlanKind.TRAINING },
        { id: "u1", role: "ADMIN" },
      );
      expect(result).toEqual({
        period: "2026-03",
        kind: ChargeKind.MONTHLY,
        created: 2,
        skipped: 1,
        failed: 0,
      });
      expect(automation.ensureAllMonthlyCharges).toHaveBeenCalledWith("2026-03", {
        id: "u1",
        role: "ADMIN",
      });
    });

    it("is idempotent for membership: a second run inserts nothing (ON CONFLICT DO NOTHING)", async () => {
      members.createQueryBuilder.mockReturnValue(mockQb({ getMany: monthlyMembers }));
      plans.find.mockResolvedValue([
        {
          id: "plan-m",
          name: "Quota",
          kind: PlanKind.MEMBERSHIP,
          billingCycle: BillingCycle.ANNUAL,
          amountCents: 1200,
          dueDay: 8,
          active: true,
        },
      ]);
      const first = mockQb({ execute: { raw: [{ id: "a" }, { id: "b" }] } });
      const second = mockQb({ execute: { raw: [] } });
      manager.createQueryBuilder.mockReturnValueOnce(first).mockReturnValueOnce(second);

      const r1 = await service.generate(
        { period: "2026", kind: PlanKind.MEMBERSHIP },
        { id: "u1", role: "ADMIN" },
      );
      const r2 = await service.generate({ period: "2026", kind: PlanKind.MEMBERSHIP });

      expect(r1).toEqual({ period: "2026", kind: ChargeKind.MEMBERSHIP, created: 2, skipped: 0 });
      expect(r2).toEqual({ period: "2026", kind: ChargeKind.MEMBERSHIP, created: 0, skipped: 2 });
      expect(first.orIgnore).toHaveBeenCalled();
      const values = first.values.mock.calls[0][0];
      expect(values).toHaveLength(2);
      expect(values[0]).toMatchObject({
        memberId: "m1",
        planId: "plan-m",
        kind: ChargeKind.MEMBERSHIP,
        period: "2026",
        amountCents: 1200,
        suggestedAmountCents: 1200,
        dueDate: "2026-01-08",
        status: ChargeStatus.PENDING,
      });
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "CHARGES_GENERATED",
          actorUserId: "u1",
          metadata: expect.objectContaining({ created: 2, skipped: 0 }),
        }),
        manager,
      );
    });

    it("an audit failure fails membership generate (inserts roll back with it)", async () => {
      members.createQueryBuilder.mockReturnValue(mockQb({ getMany: monthlyMembers }));
      plans.find.mockResolvedValue([
        {
          id: "plan-m",
          kind: PlanKind.MEMBERSHIP,
          billingCycle: BillingCycle.ANNUAL,
          amountCents: 1200,
          dueDay: 8,
          active: true,
        },
      ]);
      manager.createQueryBuilder.mockReturnValue(mockQb({ execute: { raw: [{ id: "a" }] } }));
      audit.record.mockRejectedValueOnce(new Error("audit insert failed"));
      await expect(
        service.generate({ period: "2026", kind: PlanKind.MEMBERSHIP }),
      ).rejects.toThrow("audit insert failed");
      expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    });

    it("skips members whose plan cycle does not match the period", async () => {
      members.createQueryBuilder.mockReturnValue(mockQb({ getMany: monthlyMembers }));
      plans.find.mockResolvedValue([
        {
          id: "plan-m",
          kind: PlanKind.MEMBERSHIP,
          billingCycle: BillingCycle.MONTHLY,
          amountCents: 1200,
          dueDay: 8,
          active: true,
        },
      ]);
      const result = await service.generate({ period: "2026", kind: PlanKind.MEMBERSHIP });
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
      expect(o.member).toMatchObject({ fullName: "Ana Silva", photoKey: "members/ana.jpg" });
      expect(o.plan).toMatchObject({ name: "Mensalidade Adultos" });
    });

    it("lists each athlete's active modalities on the row (no more «Plano» column)", async () => {
      charges.createQueryBuilder.mockReturnValue(
        mockQb({ getManyAndCount: [[makeCharge({ id: "c1" }), makeCharge({ id: "c2", memberId: "m2", member: { id: "m2", fullName: "Rui", email: null, phone: null, guardianPhone: null, memberNumber: null } })], 2] }),
      );
      payments.createQueryBuilder.mockReturnValue(mockQb({ getRawMany: [] }));
      dataSource.query
        .mockResolvedValueOnce([]) // price groups pending confirmation
        .mockResolvedValueOnce([
          { memberId: "m1", name: "Boxe" },
          { memberId: "m1", name: "Kickboxing" },
        ]);
      const res = await service.list({});
      expect(res.items[0].member?.modalities).toEqual(["Boxe", "Kickboxing"]);
      expect(res.items[1].member?.modalities).toEqual([]);
      const sql = String((dataSource.query.mock.calls[1] as unknown[])[0]);
      expect(sql).toContain('mm."endedAt" IS NULL');
    });

    it("tells the row which notification channels can reach the athlete and when it was last notified", async () => {
      charges.createQueryBuilder.mockReturnValue(
        mockQb({
          getManyAndCount: [
            [
              makeCharge({ id: "c1" }),
              makeCharge({
                id: "c2",
                memberId: "m2",
                member: { id: "m2", fullName: "Rui", email: null, guardianEmail: "mae@example.com", phone: "123", guardianPhone: null, memberNumber: null },
              }),
            ],
            2,
          ],
        }),
      );
      payments.createQueryBuilder.mockReturnValue(mockQb({ getRawMany: [] }));
      dataSource.query
        .mockResolvedValueOnce([]) // price groups pending confirmation
        .mockResolvedValueOnce([]) // modalities
        .mockResolvedValueOnce([{ memberId: "m1", lastAt: new Date("2026-12-08T10:00:00.000Z") }]);
      const res = await service.list({});
      expect(res.items[0].member).toMatchObject({ hasEmail: true, hasPhone: true });
      expect(res.items[0].lastNotifiedAt).toBe("2026-12-08T10:00:00.000Z");
      // Guardian email counts; "123" is not a valid phone.
      expect(res.items[1].member).toMatchObject({ hasEmail: true, hasPhone: false });
      expect(res.items[1].lastNotifiedAt).toBeNull();
      const sql = String((dataSource.query.mock.calls[2] as unknown[])[0]);
      expect(sql).toContain('"NotificationRecipient"');
      expect(sql).toContain("NOT IN ('SKIPPED', 'FAILED')");
    });

    it("applies the overdueOnly filter", async () => {
      const qb = mockQb({ getManyAndCount: [[], 0] });
      charges.createQueryBuilder.mockReturnValue(qb);
      await service.list({ overdueOnly: "true" });
      const clauses = qb.andWhere.mock.calls.map((c) => c[0]);
      expect(clauses).toContain("c.dueDate < :overdueBefore");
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

  describe("recordMemberPayment", () => {
    it("allocates across open charges and marks the first as PARTIAL when needed", async () => {
      const registration = makeCharge({
        id: "c-reg",
        kind: ChargeKind.REGISTRATION,
        amountCents: 1000,
        dueDate: "2000-01-08",
      });
      const monthly = makeCharge({
        id: "c-mon",
        kind: ChargeKind.MONTHLY,
        amountCents: 3000,
        dueDate: "2000-02-08",
      });
      txMembers.findOneBy.mockResolvedValue({ id: "m1" });
      const openQb = mockQb({ getMany: [registration, monthly] });
      txCharges.createQueryBuilder.mockReturnValue(openQb);
      txPayments.createQueryBuilder.mockReturnValue(mockQb({ getRawOne: { sum: "0" } }));

      const result = await service.recordMemberPayment(
        { memberId: "m1", amountCents: 1500, method: PaymentMethod.CASH },
        { id: "u1", role: "ADMIN" },
      );

      expect(result.allocations).toHaveLength(2);
      expect(result.allocations[0]).toMatchObject({
        chargeId: "c-reg",
        amountCents: 1000,
        chargeStatus: ChargeStatus.PAID,
      });
      expect(result.allocations[1]).toMatchObject({
        chargeId: "c-mon",
        amountCents: 500,
        chargeStatus: ChargeStatus.PARTIAL,
      });
      expect(result).not.toHaveProperty("unallocatedCents");
      expect(txPayments.save).toHaveBeenCalledTimes(2);
    });

    it("rejects overpayment with 400 pt-PT message", async () => {
      const monthly = makeCharge({
        id: "c-mon",
        kind: ChargeKind.MONTHLY,
        amountCents: 1000,
        dueDate: "2000-02-08",
      });
      txMembers.findOneBy.mockResolvedValue({ id: "m1" });
      const openQb = mockQb({ getMany: [monthly] });
      txCharges.createQueryBuilder.mockReturnValue(openQb);
      txPayments.createQueryBuilder.mockReturnValue(mockQb({ getRawOne: { sum: "0" } }));

      await expect(
        service.recordMemberPayment({
          memberId: "m1",
          amountCents: 1500,
          method: PaymentMethod.CASH,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.recordMemberPayment({
          memberId: "m1",
          amountCents: 1500,
          method: PaymentMethod.CASH,
        }),
      ).rejects.toThrow(/superior ao total em dívida/);
      expect(txPayments.save).not.toHaveBeenCalled();
    });

    it("pays off exact debt with a single allocation", async () => {
      const monthly = makeCharge({
        id: "c-mon",
        kind: ChargeKind.MONTHLY,
        amountCents: 2000,
        dueDate: "2000-02-08",
      });
      txMembers.findOneBy.mockResolvedValue({ id: "m1" });
      txCharges.createQueryBuilder.mockReturnValue(mockQb({ getMany: [monthly] }));
      txPayments.createQueryBuilder.mockReturnValue(mockQb({ getRawOne: { sum: "0" } }));

      const result = await service.recordMemberPayment({
        memberId: "m1",
        amountCents: 2000,
        method: PaymentMethod.CASH,
      });

      expect(result.allocations).toHaveLength(1);
      expect(result.allocations[0]).toMatchObject({
        chargeId: "c-mon",
        amountCents: 2000,
        chargeStatus: ChargeStatus.PAID,
      });
      expect(txPayments.save).toHaveBeenCalledTimes(1);
    });

    it("orders open charges by due date then registration before monthly on ties", async () => {
      const registration = makeCharge({
        id: "c-reg",
        kind: ChargeKind.REGISTRATION,
        amountCents: 500,
        dueDate: "2000-01-08",
      });
      const monthly = makeCharge({
        id: "c-mon",
        kind: ChargeKind.MONTHLY,
        amountCents: 3000,
        dueDate: "2000-01-08",
      });
      txMembers.findOneBy.mockResolvedValue({ id: "m1" });
      const openQb = mockQb({ getMany: [registration, monthly] });
      txCharges.createQueryBuilder.mockReturnValue(openQb);
      txPayments.createQueryBuilder.mockReturnValue(mockQb({ getRawOne: { sum: "0" } }));

      const result = await service.recordMemberPayment({
        memberId: "m1",
        amountCents: 500,
        method: PaymentMethod.CASH,
      });

      expect(openQb.addOrderBy.mock.calls.map((c) => String(c[0]))).toEqual(
        expect.arrayContaining([expect.stringContaining("REGISTRATION")]),
      );
      expect(result.allocations).toHaveLength(1);
      expect(result.allocations[0].chargeId).toBe("c-reg");
    });

    it("overrideAmount rejects below already paid and caps at 100000", async () => {
      const charge = makeCharge({ status: ChargeStatus.PARTIAL, amountCents: 3000 });
      txCharges.createQueryBuilder.mockReturnValue(mockQb({ getOne: charge }));
      txPayments.createQueryBuilder.mockReturnValue(mockQb({ getRawOne: { sum: "1500" } }));
      txCharges.update = vi.fn(async () => undefined);
      txCharges.findOneByOrFail = vi.fn(async () => ({
        ...charge,
        amountCents: 2000,
        amountOverridden: true,
        status: ChargeStatus.PARTIAL,
      }));

      await expect(
        service.overrideAmount("c1", { amountCents: 1000, reason: "Erro" }, { id: "u1" }),
      ).rejects.toThrow(/inferior ao já pago/);

      await expect(
        service.overrideAmount("c1", { amountCents: 100_001, reason: "Erro" }, { id: "u1" }),
      ).rejects.toThrow(/não pode exceder/);
    });

    it("override to 0 with nothing paid settles the charge as PAID", async () => {
      const charge = makeCharge({ status: ChargeStatus.PENDING, amountCents: 3000 });
      txCharges.createQueryBuilder.mockReturnValue(mockQb({ getOne: charge }));
      txPayments.createQueryBuilder.mockReturnValue(mockQb({ getRawOne: { sum: "0" } }));
      txCharges.update = vi.fn(async () => undefined);
      txCharges.findOneByOrFail = vi.fn(async () => ({
        ...charge,
        amountCents: 0,
        amountOverridden: true,
        status: ChargeStatus.PAID,
      }));
      await service.overrideAmount("c1", { amountCents: 0, reason: "Oferta" }, { id: "u1" });
      expect(txCharges.update).toHaveBeenCalledWith(
        { id: "c1" },
        expect.objectContaining({
          amountCents: 0,
          amountOverridden: true,
          status: ChargeStatus.PAID,
        }),
      );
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
      expect(res).toMatchObject({
        status: ChargeStatus.WAIVED,
        waivedReason: "Bolsa",
        waiverReason: ChargeWaiverReason.OTHER,
      });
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

  describe("createOneOff", () => {
    const dto = { memberId: "m1", amountCents: 2500, dueDate: "2026-06-15", description: "Kimono" };

    beforeEach(() => {
      // The deprecated training plan is still on the row; it must never be read.
      txMembers.findOneBy.mockResolvedValue({
        id: "m1",
        isAthlete: true,
        trainingPlanId: "plan-t",
        membershipPlanId: "plan-m",
      });
      txPlans.findOneBy.mockImplementation(async ({ id }: { id: string }) =>
        id === "plan-m"
          ? { id: "plan-m", kind: PlanKind.MEMBERSHIP }
          : id === "plan-t"
            ? { id: "plan-t", kind: PlanKind.TRAINING }
            : null,
      );
    });

    it("creates a PENDING charge with a synthetic period and audits it in the transaction", async () => {
      const res = await service.createOneOff(dto, { id: "u1", role: "ADMIN" });
      // An athlete's one-off has no plan (never the deprecated training plan).
      expect(res).toMatchObject({
        memberId: "m1",
        planId: null,
        kind: ChargeKind.MONTHLY,
        amountCents: 2500,
        dueDate: "2026-06-15",
        status: ChargeStatus.PENDING,
      });
      // varchar(10) + UNIQUE (memberId, planId, period): fits the column, never YYYY-MM.
      expect(res.period).toMatch(/^OO[0-9a-f]{8}$/);
      expect(res.period).toHaveLength(10);
      expect(txCharges.save).toHaveBeenCalled();
      expect(charges.save).not.toHaveBeenCalled();
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "CHARGE_CREATED",
          entityType: "Charge",
          actorUserId: "u1",
          metadata: expect.objectContaining({ oneOff: true, description: "Kimono" }),
        }),
        manager,
      );
      // No BullMQ work happens inside (or after) a one-off creation.
      expect(queue.add).not.toHaveBeenCalled();
    });

    it("two one-offs for the same member and plan get different periods", async () => {
      const a = await service.createOneOff(dto);
      const b = await service.createOneOff(dto);
      expect(a.period).not.toBe(b.period);
    });

    it("uses an explicit planId and takes kind from the plan", async () => {
      const res = await service.createOneOff({ ...dto, planId: "plan-m" });
      expect(res).toMatchObject({ planId: "plan-m", kind: PlanKind.MEMBERSHIP });
    });

    it("falls back to the member's membership plan when kind=MEMBERSHIP", async () => {
      const res = await service.createOneOff({ ...dto, kind: PlanKind.MEMBERSHIP });
      expect(res).toMatchObject({ planId: "plan-m", kind: PlanKind.MEMBERSHIP });
    });

    it("a sócio who is not an athlete falls back to the membership plan", async () => {
      txMembers.findOneBy.mockResolvedValue({
        id: "m1",
        isAthlete: false,
        trainingPlanId: "plan-t",
        membershipPlanId: "plan-m",
      });
      const res = await service.createOneOff(dto);
      expect(res.planId).toBe("plan-m");
    });

    it("kind=TRAINING for a non-athlete without a plan → 400", async () => {
      txMembers.findOneBy.mockResolvedValue({ id: "m1", isAthlete: false, membershipPlanId: "plan-m" });
      await expect(service.createOneOff({ ...dto, kind: PlanKind.TRAINING })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it("400 when a sócio has no plan to resolve", async () => {
      txMembers.findOneBy.mockResolvedValue({ id: "m1", isAthlete: false, membershipPlanId: null });
      await expect(service.createOneOff(dto)).rejects.toBeInstanceOf(BadRequestException);
      expect(txCharges.save).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it("404 when the member does not exist", async () => {
      txMembers.findOneBy.mockResolvedValue(null);
      await expect(service.createOneOff(dto)).rejects.toBeInstanceOf(NotFoundException);
      expect(txCharges.save).not.toHaveBeenCalled();
    });

    it("404 when the plan does not exist", async () => {
      await expect(service.createOneOff({ ...dto, planId: "nope" })).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it("400 when kind and plan disagree", async () => {
      await expect(
        service.createOneOff({ ...dto, planId: "plan-m", kind: PlanKind.TRAINING }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it.each(["2026-02-31", "2026-13-01", "15/06/2026"])("400 for the invalid dueDate %s", async (dueDate) => {
      await expect(service.createOneOff({ ...dto, dueDate })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });

    it("403 when the module of the plan kind is disabled", async () => {
      modules.isEnabled.mockImplementation(async (key: string) => key !== "payments");
      await expect(service.createOneOff(dto)).rejects.toBeInstanceOf(ForbiddenException);
      expect(txCharges.save).not.toHaveBeenCalled();
    });

    it("an audit failure fails the creation (the insert rolls back with it)", async () => {
      audit.record.mockRejectedValueOnce(new Error("audit insert failed"));
      await expect(service.createOneOff(dto)).rejects.toThrow("audit insert failed");
      expect(audit.record.mock.calls[0][1]).toBe(manager);
    });
  });

  describe("update", () => {
    function lockForUpdate(charge: unknown, payments = 0) {
      const qb = mockQb({ getOne: charge });
      txCharges.createQueryBuilder.mockReturnValue(qb);
      txPayments.count.mockResolvedValue(payments);
      return qb;
    }

    it("changes the due date of an unpaid charge under a FOR UPDATE lock", async () => {
      const qb = lockForUpdate(makeCharge());
      const res = await service.update("c1", { dueDate: "2026-07-01" }, { id: "u1", role: "ADMIN" });
      expect(qb.setLock).toHaveBeenCalledWith("pessimistic_write");
      expect(res).toMatchObject({ dueDate: "2026-07-01", amountCents: 3000, period: "2026-03" });
      expect(txCharges.save).toHaveBeenCalled();
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "CHARGE_UPDATED",
          entityId: "c1",
          metadata: expect.objectContaining({
            before: { dueDate: "2999-03-08", amountCents: 3000 },
            after: { dueDate: "2026-07-01", amountCents: 3000 },
          }),
        }),
        manager,
      );
    });

    it("400 when the body tries to set amountCents directly", async () => {
      await expect(
        service.update("c1", { amountCents: 4000 } as never),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });

    it("still allows moving the dueDate when payments exist or the charge is PAID", async () => {
      lockForUpdate(makeCharge({ status: ChargeStatus.PAID }), 2);
      const res = await service.update("c1", { dueDate: "2026-08-01" });
      expect(res.dueDate).toBe("2026-08-01");
      expect(res.amountCents).toBe(3000);
      expect(txPayments.count).not.toHaveBeenCalled();
    });

    it("a description is audit-only: it never touches Charge columns", async () => {
      lockForUpdate(makeCharge());
      const res = await service.update("c1", { description: "nota" });
      expect(res).not.toHaveProperty("description");
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ metadata: expect.objectContaining({ description: "nota" }) }),
        manager,
      );
    });

    it("400 with nothing to change, 400 for an invalid date (before any transaction)", async () => {
      await expect(service.update("c1", {})).rejects.toBeInstanceOf(BadRequestException);
      await expect(service.update("c1", { dueDate: "2026-02-30" })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });

    it("404 when the charge does not exist", async () => {
      lockForUpdate(null);
      await expect(service.update("nope", { dueDate: "2026-08-01" })).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it("403 when the module is disabled", async () => {
      modules.isEnabled.mockResolvedValue(false);
      lockForUpdate(makeCharge());
      await expect(service.update("c1", { dueDate: "2026-08-01" })).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it("an audit failure fails the update (same transaction)", async () => {
      lockForUpdate(makeCharge());
      audit.record.mockRejectedValueOnce(new Error("audit insert failed"));
      await expect(service.update("c1", { dueDate: "2026-08-01" })).rejects.toThrow("audit insert failed");
      expect(audit.record.mock.calls[0][1]).toBe(manager);
    });
  });

  describe("remove", () => {
    function lockForRemove(charge: unknown, payments = 0) {
      const qb = mockQb({ getOne: charge });
      txCharges.createQueryBuilder.mockReturnValue(qb);
      txPayments.count.mockResolvedValue(payments);
      return qb;
    }

    it("deletes a charge with zero payments that is not PAID, auditing in the transaction", async () => {
      const qb = lockForRemove(makeCharge());
      const res = await service.remove("c1", { id: "u1", role: "ADMIN" });
      expect(res).toEqual({ ok: true });
      expect(qb.setLock).toHaveBeenCalledWith("pessimistic_write");
      expect(txPayments.count).toHaveBeenCalledWith({ where: { chargeId: "c1" } });
      expect(txCharges.delete).toHaveBeenCalledWith({ id: "c1" });
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: "CHARGE_DELETED", entityId: "c1" }),
        manager,
      );
    });

    it("counts payments BEFORE deleting (never relies on ON DELETE CASCADE)", async () => {
      lockForRemove(makeCharge());
      const order: string[] = [];
      txPayments.count.mockImplementation(async () => {
        order.push("count");
        return 0;
      });
      txCharges.delete.mockImplementation(async () => {
        order.push("delete");
        return { affected: 1 };
      });
      await service.remove("c1");
      expect(order).toEqual(["count", "delete"]);
    });

    it("also deletes a WAIVED charge that has no payments", async () => {
      lockForRemove(makeCharge({ status: ChargeStatus.WAIVED }));
      await expect(service.remove("c1")).resolves.toEqual({ ok: true });
      expect(txCharges.delete).toHaveBeenCalled();
    });

    it("409 with the «Dispensar» message when payments exist", async () => {
      lockForRemove(makeCharge({ status: ChargeStatus.PARTIAL }), 2);
      const err = await service.remove("c1").catch((e) => e);
      expect(err).toBeInstanceOf(ConflictException);
      expect(err.message).toBe(DELETE_CHARGE_CONFLICT);
      expect(err.message).toBe(
        "Esta cobrança tem pagamentos ou já está paga. Usa «Dispensar» em vez de eliminar.",
      );
      expect(txCharges.delete).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it("409 when a WAIVED charge still has payments (counted, not inferred from status)", async () => {
      lockForRemove(makeCharge({ status: ChargeStatus.WAIVED }), 1);
      await expect(service.remove("c1")).rejects.toBeInstanceOf(ConflictException);
      expect(txCharges.delete).not.toHaveBeenCalled();
    });

    it("409 when the charge is PAID", async () => {
      lockForRemove(makeCharge({ status: ChargeStatus.PAID }), 0);
      await expect(service.remove("c1")).rejects.toBeInstanceOf(ConflictException);
      expect(txCharges.delete).not.toHaveBeenCalled();
    });

    it("404 when the charge does not exist", async () => {
      lockForRemove(null);
      await expect(service.remove("nope")).rejects.toBeInstanceOf(NotFoundException);
      expect(txCharges.delete).not.toHaveBeenCalled();
    });

    it("403 when the module is disabled", async () => {
      modules.isEnabled.mockResolvedValue(false);
      lockForRemove(makeCharge());
      await expect(service.remove("c1")).rejects.toBeInstanceOf(ForbiddenException);
      expect(txCharges.delete).not.toHaveBeenCalled();
    });

    it("an audit failure fails the delete (the delete rolls back with it)", async () => {
      lockForRemove(makeCharge());
      audit.record.mockRejectedValueOnce(new Error("audit insert failed"));
      await expect(service.remove("c1")).rejects.toThrow("audit insert failed");
      expect(audit.record.mock.calls[0][1]).toBe(manager);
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

    it(
      "caps the export at EXPORT_MAX_ROWS and reports truncated=true",
      async () => {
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
      },
      20_000,
    );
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
