import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  BillingSettings,
  Charge,
  ChargeKind,
  ChargeStatus,
  Member,
  MemberModality,
  MemberStatus,
  Payment,
  REGISTRATION_PERIOD,
} from "@vh/database";
import * as billingUtils from "./billing.utils";
import {
  BillingAutomationService,
  reactivationRegistrationPeriod,
} from "./billing-automation.service";

describe("BillingAutomationService", () => {
  const billingSettings = {
    findOne: vi.fn(),
    save: vi.fn(async (x) => x),
    create: vi.fn((x) => x),
  };
  const members = { find: vi.fn(), findOneBy: vi.fn() };
  const audit = { record: vi.fn(async () => undefined) };
  const modules = { isEnabled: vi.fn(async () => true) };
  const dataSource = {
    transaction: vi.fn(async (fn: (m: unknown) => unknown) => fn(manager)),
    getRepository: vi.fn(),
    query: vi.fn(),
  };

  let manager: {
    getRepository: ReturnType<typeof vi.fn>;
    createQueryBuilder: ReturnType<typeof vi.fn>;
  };
  let service: BillingAutomationService;

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    billingSettings.findOne.mockResolvedValue({
      id: "default",
      registrationFeeCents: 2500,
      chargeRegistrationOnReactivate: false,
      prorateFirstMonth: false,
    });
    modules.isEnabled.mockResolvedValue(true);
    manager = {
      getRepository: vi.fn(),
      createQueryBuilder: vi.fn(),
    };
    dataSource.transaction.mockImplementation(async (fn: (m: unknown) => unknown) =>
      fn(manager),
    );
    service = new BillingAutomationService(
      dataSource as never,
      billingSettings as never,
      members as never,
      audit as never,
      modules as never,
    );
  });

  it("suggestedMonthlyForMember sums price groups from active modalities", async () => {
    const mmRepo = {
      createQueryBuilder: vi.fn(() => ({
        innerJoinAndSelect: vi.fn().mockReturnThis(),
        leftJoinAndSelect: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        andWhere: vi.fn().mockReturnThis(),
        getMany: vi.fn().mockResolvedValue([
          {
            modality: {
              priceGroup: {
                id: "pg_a",
                monthlyPriceCents: 3500,
                addOnPriceCents: null,
                active: true,
              },
            },
          },
          {
            modality: {
              priceGroup: {
                id: "pg_b",
                monthlyPriceCents: 1500,
                addOnPriceCents: 1500,
                active: true,
              },
            },
          },
        ]),
      })),
    };
    dataSource.getRepository.mockReturnValue(mmRepo);

    const result = await service.suggestedMonthlyForMember("m1");
    expect(result.suggestedAmountCents).toBe(5000);
    expect(result.primaryGroupId).toBe("pg_a");
  });

  it("ensureRegistrationCharge is idempotent with period INSCRICAO (insert or ignore)", async () => {
    const values = vi.fn().mockReturnThis();
    const execute = vi
      .fn()
      .mockResolvedValueOnce({ raw: [{ id: "c1" }] })
      .mockResolvedValueOnce({ raw: [] });
    manager.createQueryBuilder.mockReturnValue({
      insert: vi.fn().mockReturnThis(),
      into: vi.fn().mockReturnThis(),
      values,
      orIgnore: vi.fn().mockReturnThis(),
      returning: vi.fn().mockReturnThis(),
      execute,
    });
    const chargeRepo = {
      findOne: vi.fn().mockResolvedValue(null),
    };
    manager.getRepository.mockImplementation((entity: unknown) => {
      if (entity === Charge) return chargeRepo;
      if (entity === BillingSettings) return billingSettings;
      if (entity === Member)
        return {
          findOneBy: vi.fn().mockResolvedValue({
            id: "m1",
            status: MemberStatus.ACTIVE,
            isAthlete: true,
          }),
        };
      return undefined;
    });

    const first = await service.ensureRegistrationCharge("m1", manager as never, {
      id: "u1",
    });
    const second = await service.ensureRegistrationCharge("m1", manager as never, {
      id: "u1",
    });

    expect(first).toBe("created");
    expect(second).toBe("skipped");
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: ChargeKind.REGISTRATION,
        period: REGISTRATION_PERIOD,
        amountCents: 2500,
        suggestedAmountCents: 2500,
      }),
    );
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it("ensureRegistrationCharge skips PAUSED / LEFT", async () => {
    manager.getRepository.mockImplementation((entity: unknown) => {
      if (entity === Charge) return { findOne: vi.fn().mockResolvedValue(null) };
      if (entity === Member)
        return {
          findOneBy: vi.fn().mockResolvedValue({
            id: "m1",
            status: MemberStatus.PAUSED,
            isAthlete: true,
          }),
        };
      return undefined;
    });
    await expect(
      service.ensureRegistrationCharge("m1", manager as never),
    ).resolves.toBe("skipped");
  });

  it("ensureRegistrationIfReactivate creates INSC-YYYY-MM when toggle on", async () => {
    billingSettings.findOne.mockResolvedValue({
      id: "default",
      registrationFeeCents: 2500,
      chargeRegistrationOnReactivate: true,
      prorateFirstMonth: false,
    });
    const period = reactivationRegistrationPeriod();
    const values = vi.fn().mockReturnThis();
    const execute = vi.fn().mockResolvedValue({ raw: [{ id: "new" }] });
    manager.createQueryBuilder.mockReturnValue({
      insert: vi.fn().mockReturnThis(),
      into: vi.fn().mockReturnThis(),
      values,
      orIgnore: vi.fn().mockReturnThis(),
      returning: vi.fn().mockReturnThis(),
      execute,
    });
    manager.getRepository.mockImplementation((entity: unknown) => {
      if (entity === Charge) return { findOne: vi.fn().mockResolvedValue(null) };
      if (entity === BillingSettings) return billingSettings;
      if (entity === Member)
        return {
          findOneBy: vi.fn().mockResolvedValue({
            id: "m1",
            status: MemberStatus.ACTIVE,
            isAthlete: true,
          }),
        };
      return undefined;
    });

    const result = await service.ensureRegistrationIfReactivate("m1", manager as never, {
      id: "u1",
    });
    expect(result).toBe("created");
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: ChargeKind.REGISTRATION,
        period,
      }),
    );
    expect(period.startsWith("INSC-")).toBe(true);
    expect(period).not.toBe(REGISTRATION_PERIOD);
  });

  it("ensureRegistrationIfReactivate does nothing when toggle off", async () => {
    billingSettings.findOne.mockResolvedValue({
      id: "default",
      registrationFeeCents: 2500,
      chargeRegistrationOnReactivate: false,
      prorateFirstMonth: false,
    });
    manager.getRepository.mockImplementation((entity: unknown) => {
      if (entity === BillingSettings) return billingSettings;
      return undefined;
    });
    await expect(
      service.ensureRegistrationIfReactivate("m1", manager as never),
    ).resolves.toBe("skipped");
  });

  it("recomputeCurrentMonthly skips overridden and charges with payments", async () => {
    const charge = {
      id: "ch1",
      memberId: "m1",
      kind: ChargeKind.MONTHLY,
      period: "2099-01",
      status: ChargeStatus.PENDING,
      suggestedAmountCents: 3000,
      amountCents: 2800,
      amountOverridden: true,
    };
    const chargeRepo = {
      createQueryBuilder: vi.fn(() => ({
        setLock: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        andWhere: vi.fn().mockReturnThis(),
        getMany: vi.fn().mockResolvedValue([]),
      })),
      update: vi.fn(),
      find: vi.fn().mockResolvedValue([charge]),
    };
    // Query returns empty because amountOverridden filter is in SQL — simulate none eligible.
    manager.getRepository.mockImplementation((entity: unknown) => {
      if (entity === Charge) return chargeRepo;
      if (entity === MemberModality)
        return {
          createQueryBuilder: vi.fn(() => ({
            innerJoinAndSelect: vi.fn().mockReturnThis(),
            leftJoinAndSelect: vi.fn().mockReturnThis(),
            where: vi.fn().mockReturnThis(),
            andWhere: vi.fn().mockReturnThis(),
            getMany: vi.fn().mockResolvedValue([]),
          })),
        };
      if (entity === Payment)
        return {
          createQueryBuilder: vi.fn(() => ({
            select: vi.fn().mockReturnThis(),
            where: vi.fn().mockReturnThis(),
            getRawOne: vi.fn().mockResolvedValue({ sum: "0" }),
          })),
        };
      return undefined;
    });

    vi.spyOn(billingUtils, "lisbonDate").mockReturnValue({
      year: 2099,
      month: 1,
      day: 10,
      ymd: "2099-01-10",
      yearMonth: "2099-01",
      daysInMonth: 31,
    });

    const updated = await service.recomputeCurrentMonthly("m1", manager as never);
    expect(updated).toBe(0);
    expect(chargeRepo.update).not.toHaveBeenCalled();
  });

  it("ensureAthleteOnCreate skips when payments module is off", async () => {
    modules.isEnabled.mockResolvedValue(false);
    await service.ensureAthleteOnCreate("m1", manager as never, { id: "u1" });
    expect(manager.getRepository).not.toHaveBeenCalled();
  });

  it("ensureAllMonthlyCharges continues after one athlete failure", async () => {
    members.find.mockResolvedValue([{ id: "m1" }, { id: "m2" }]);
    let calls = 0;
    dataSource.transaction.mockImplementation(async (fn: (m: unknown) => unknown) => {
      calls += 1;
      if (calls === 1) throw new Error("boom");
      // second athlete: skipped existing
      manager.getRepository.mockImplementation((entity: unknown) => {
        if (entity === Member)
          return {
            findOneBy: vi.fn().mockResolvedValue({
              id: "m2",
              status: MemberStatus.ACTIVE,
              isAthlete: true,
            }),
          };
        if (entity === Charge)
          return { findOne: vi.fn().mockResolvedValue({ id: "exists" }) };
        return undefined;
      });
      return fn(manager);
    });

    const result = await service.ensureAllMonthlyCharges("2099-01", { id: "u1" });
    expect(result.failed).toBe(1);
    expect(result.skipped + result.created).toBe(1);
  });

  it("dueDateForMonthlyPeriod uses max(8th, today Lisbon)", () => {
    vi.spyOn(billingUtils, "todayLisbonDateString").mockReturnValue("2026-03-15");
    expect(service.dueDateForMonthlyPeriod("2026-03")).toBe("2026-03-15");
    vi.spyOn(billingUtils, "todayLisbonDateString").mockReturnValue("2026-03-02");
    expect(service.dueDateForMonthlyPeriod("2026-03")).toBe("2026-03-08");
  });

  it("ensureMonthlyCharge prorates the first month only when enabled", async () => {
    billingSettings.findOne.mockResolvedValue({
      id: "default",
      registrationFeeCents: 2500,
      chargeRegistrationOnReactivate: false,
      prorateFirstMonth: true,
    });
    const values = vi.fn().mockReturnThis();
    const execute = vi.fn().mockResolvedValue({ raw: [{ id: "new" }] });
    manager.createQueryBuilder.mockReturnValue({
      insert: vi.fn().mockReturnThis(),
      into: vi.fn().mockReturnThis(),
      values,
      orIgnore: vi.fn().mockReturnThis(),
      returning: vi.fn().mockReturnThis(),
      execute,
    });
    const chargeRepo = {
      findOne: vi.fn().mockResolvedValue(null),
      count: vi.fn().mockResolvedValue(0),
    };
    const mmRepo = {
      createQueryBuilder: vi.fn(() => ({
        innerJoinAndSelect: vi.fn().mockReturnThis(),
        leftJoinAndSelect: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        andWhere: vi.fn().mockReturnThis(),
        getMany: vi.fn().mockResolvedValue([
          {
            modality: {
              priceGroup: {
                id: "pg_a",
                monthlyPriceCents: 3100,
                addOnPriceCents: null,
                active: true,
              },
            },
          },
        ]),
      })),
    };
    manager.getRepository.mockImplementation((entity: unknown) => {
      if (entity === Charge) return chargeRepo;
      if (entity === BillingSettings) return billingSettings;
      if (entity === MemberModality) return mmRepo;
      if (entity === Member)
        return {
          findOneBy: vi.fn().mockResolvedValue({
            id: "m1",
            status: MemberStatus.ACTIVE,
            isAthlete: true,
          }),
        };
      return undefined;
    });

    vi.spyOn(billingUtils, "lisbonDate").mockReturnValue({
      year: 2099,
      month: 6,
      day: 20,
      ymd: "2099-06-20",
      yearMonth: "2099-06",
      daysInMonth: 30,
    });

    const created = await service.ensureMonthlyCharge("m1", "2099-06", manager as never, {
      id: "u1",
    });
    expect(created).toBe("created");
    // 20th of a 30-day month: 11/30 of 3100 = 1137.
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({
        suggestedAmountCents: 1137,
        amountCents: 1137,
        prorationRatio: "11/30",
      }),
    );

    billingSettings.findOne.mockResolvedValue({
      id: "default",
      registrationFeeCents: 2500,
      chargeRegistrationOnReactivate: false,
      prorateFirstMonth: false,
    });
    chargeRepo.findOne.mockResolvedValue(null);
    chargeRepo.count.mockResolvedValue(0);
    values.mockClear();

    await service.ensureMonthlyCharge("m1", "2099-07", manager as never);
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({
        suggestedAmountCents: 3100,
        amountCents: 3100,
        prorationRatio: null,
      }),
    );
  });

  it("does not create a 0 EUR monthly charge", async () => {
    const execute = vi.fn();
    manager.createQueryBuilder.mockReturnValue({
      insert: vi.fn().mockReturnThis(),
      into: vi.fn().mockReturnThis(),
      values: vi.fn().mockReturnThis(),
      orIgnore: vi.fn().mockReturnThis(),
      returning: vi.fn().mockReturnThis(),
      execute,
    });
    manager.getRepository.mockImplementation((entity: unknown) => {
      if (entity === Charge) return { findOne: vi.fn().mockResolvedValue(null), count: vi.fn() };
      if (entity === BillingSettings) return billingSettings;
      if (entity === MemberModality)
        return {
          createQueryBuilder: vi.fn(() => ({
            innerJoinAndSelect: vi.fn().mockReturnThis(),
            leftJoinAndSelect: vi.fn().mockReturnThis(),
            where: vi.fn().mockReturnThis(),
            andWhere: vi.fn().mockReturnThis(),
            getMany: vi.fn().mockResolvedValue([]),
          })),
        };
      if (entity === Member)
        return {
          findOneBy: vi.fn().mockResolvedValue({
            id: "m1",
            status: MemberStatus.ACTIVE,
            isAthlete: true,
          }),
        };
      return undefined;
    });
    await expect(service.ensureMonthlyCharge("m1", "2099-08", manager as never)).resolves.toBe(
      "skipped",
    );
    expect(execute).not.toHaveBeenCalled();
  });

  it("recompute keeps the stored proration when a modality is added later", async () => {
    vi.spyOn(billingUtils, "lisbonDate").mockReturnValue({
      year: 2026,
      month: 3,
      day: 20,
      ymd: "2026-03-20",
      yearMonth: "2026-03",
      daysInMonth: 31,
    });
    const update = vi.fn();
    const charge = {
      id: "ch1",
      memberId: "m1",
      kind: ChargeKind.MONTHLY,
      period: "2026-03",
      status: ChargeStatus.PENDING,
      suggestedAmountCents: 1355,
      amountCents: 1355,
      amountOverridden: false,
      prorationRatio: "12/31",
    };
    manager.getRepository.mockImplementation((entity: unknown) => {
      if (entity === Charge)
        return {
          createQueryBuilder: vi.fn(() => ({
            setLock: vi.fn().mockReturnThis(),
            where: vi.fn().mockReturnThis(),
            andWhere: vi.fn().mockReturnThis(),
            getMany: vi.fn().mockResolvedValue([charge]),
          })),
          update,
        };
      if (entity === Payment)
        return {
          createQueryBuilder: vi.fn(() => ({
            select: vi.fn().mockReturnThis(),
            where: vi.fn().mockReturnThis(),
            getRawOne: vi.fn().mockResolvedValue({ sum: "0" }),
          })),
        };
      if (entity === MemberModality)
        return {
          createQueryBuilder: vi.fn(() => ({
            innerJoinAndSelect: vi.fn().mockReturnThis(),
            leftJoinAndSelect: vi.fn().mockReturnThis(),
            where: vi.fn().mockReturnThis(),
            andWhere: vi.fn().mockReturnThis(),
            getMany: vi.fn().mockResolvedValue([
              {
                modality: {
                  priceGroup: {
                    id: "pg_a",
                    monthlyPriceCents: 3500,
                    addOnPriceCents: null,
                    active: true,
                  },
                },
              },
              {
                modality: {
                  priceGroup: {
                    id: "pg_b",
                    monthlyPriceCents: 1500,
                    addOnPriceCents: 1500,
                    active: true,
                  },
                },
              },
            ]),
          })),
        };
      return undefined;
    });

    const updated = await service.recomputeCurrentMonthly("m1", manager as never, {
      id: "u1",
      role: "ADMIN",
    });
    expect(updated).toBe(1);
    // Full groups 5000 * 12/31 = 1935.
    expect(update).toHaveBeenCalledWith(
      { id: "ch1" },
      expect.objectContaining({ amountCents: 1935, suggestedAmountCents: 1935 }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "CHARGE_RECOMPUTED",
        actorUserId: "u1",
        actorRole: "ADMIN",
      }),
      manager,
    );
  });

  it("recompute without a user is attributed to system", async () => {
    vi.spyOn(billingUtils, "lisbonDate").mockReturnValue({
      year: 2026,
      month: 3,
      day: 2,
      ymd: "2026-03-02",
      yearMonth: "2026-03",
      daysInMonth: 31,
    });
    const charge = {
      id: "ch1",
      suggestedAmountCents: 3500,
      amountCents: 3500,
      amountOverridden: false,
      prorationRatio: null,
      status: ChargeStatus.PENDING,
    };
    manager.getRepository.mockImplementation((entity: unknown) => {
      if (entity === Charge)
        return {
          createQueryBuilder: vi.fn(() => ({
            setLock: vi.fn().mockReturnThis(),
            where: vi.fn().mockReturnThis(),
            andWhere: vi.fn().mockReturnThis(),
            getMany: vi.fn().mockResolvedValue([charge]),
          })),
          update: vi.fn(),
        };
      if (entity === Payment)
        return {
          createQueryBuilder: vi.fn(() => ({
            select: vi.fn().mockReturnThis(),
            where: vi.fn().mockReturnThis(),
            getRawOne: vi.fn().mockResolvedValue({ sum: "0" }),
          })),
        };
      if (entity === MemberModality)
        return {
          createQueryBuilder: vi.fn(() => ({
            innerJoinAndSelect: vi.fn().mockReturnThis(),
            leftJoinAndSelect: vi.fn().mockReturnThis(),
            where: vi.fn().mockReturnThis(),
            andWhere: vi.fn().mockReturnThis(),
            getMany: vi.fn().mockResolvedValue([
              {
                modality: {
                  priceGroup: {
                    id: "pg_a",
                    monthlyPriceCents: 3500,
                    addOnPriceCents: null,
                    active: true,
                  },
                },
              },
            ]),
          })),
        };
      return undefined;
    });
    await service.recomputeCurrentMonthly("m1", manager as never);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: null,
        actorRole: "system",
        metadata: expect.objectContaining({ actor: "system" }),
      }),
      manager,
    );
  });

  it.each([true, false])(
    "active athlete with no registration gets only INSCRICAO (toggle %s)",
    async (toggle) => {
      billingSettings.findOne.mockResolvedValue({
        id: "default",
        registrationFeeCents: 2500,
        chargeRegistrationOnReactivate: toggle,
        prorateFirstMonth: false,
      });
      const values = vi.fn().mockReturnThis();
      manager.createQueryBuilder.mockReturnValue({
        insert: vi.fn().mockReturnThis(),
        into: vi.fn().mockReturnThis(),
        values,
        orIgnore: vi.fn().mockReturnThis(),
        returning: vi.fn().mockReturnThis(),
        execute: vi.fn().mockResolvedValue({ raw: [{ id: "new" }] }),
      });
      manager.getRepository.mockImplementation((entity: unknown) => {
        if (entity === Charge)
          return { findOne: vi.fn().mockResolvedValue(null), count: vi.fn().mockResolvedValue(1) };
        if (entity === BillingSettings) return billingSettings;
        if (entity === Member)
          return {
            findOneBy: vi.fn().mockResolvedValue({
              id: "m1",
              status: MemberStatus.ACTIVE,
              isAthlete: true,
            }),
          };
        if (entity === MemberModality)
          return {
            createQueryBuilder: vi.fn(() => ({
              innerJoinAndSelect: vi.fn().mockReturnThis(),
              leftJoinAndSelect: vi.fn().mockReturnThis(),
              where: vi.fn().mockReturnThis(),
              andWhere: vi.fn().mockReturnThis(),
              getMany: vi.fn().mockResolvedValue([]),
            })),
          };
        return undefined;
      });
      await service.ensureBillingForActiveAthlete(
        "m1",
        { reactivating: true },
        manager as never,
        { id: "u1" },
      );
      const periods = values.mock.calls.map(
        (call) => (call[0] as { period?: string }).period,
      );
      expect(periods).toContain(REGISTRATION_PERIOD);
      expect(periods.some((period) => period?.startsWith("INSC-"))).toBe(false);
    },
  );

  it("reactivation with an existing registration uses INSC-YYYY-MM only when the toggle is on", async () => {
    billingSettings.findOne.mockResolvedValue({
      id: "default",
      registrationFeeCents: 2500,
      chargeRegistrationOnReactivate: true,
      prorateFirstMonth: false,
    });
    const values = vi.fn().mockReturnThis();
    manager.createQueryBuilder.mockReturnValue({
      insert: vi.fn().mockReturnThis(),
      into: vi.fn().mockReturnThis(),
      values,
      orIgnore: vi.fn().mockReturnThis(),
      returning: vi.fn().mockReturnThis(),
      execute: vi.fn().mockResolvedValue({ raw: [{ id: "new" }] }),
    });
    manager.getRepository.mockImplementation((entity: unknown) => {
      if (entity === Charge)
        return {
          findOne: vi.fn(async (query: { where?: { period?: string } }) =>
            query.where?.period ? null : { id: "existing-inscricao" },
          ),
          count: vi.fn().mockResolvedValue(1),
        };
      if (entity === BillingSettings) return billingSettings;
      if (entity === Member)
        return {
          findOneBy: vi.fn().mockResolvedValue({
            id: "m1",
            status: MemberStatus.ACTIVE,
            isAthlete: true,
          }),
        };
      if (entity === MemberModality)
        return {
          createQueryBuilder: vi.fn(() => ({
            innerJoinAndSelect: vi.fn().mockReturnThis(),
            leftJoinAndSelect: vi.fn().mockReturnThis(),
            where: vi.fn().mockReturnThis(),
            andWhere: vi.fn().mockReturnThis(),
            getMany: vi.fn().mockResolvedValue([]),
          })),
        };
      return undefined;
    });
    await service.ensureBillingForActiveAthlete(
      "m1",
      { reactivating: true },
      manager as never,
      { id: "u1" },
    );
    const periods = values.mock.calls.map((call) => (call[0] as { period?: string }).period);
    expect(periods).not.toContain(REGISTRATION_PERIOD);
    expect(periods.some((period) => period?.startsWith("INSC-"))).toBe(true);

    values.mockClear();
    billingSettings.findOne.mockResolvedValue({
      id: "default",
      registrationFeeCents: 2500,
      chargeRegistrationOnReactivate: false,
      prorateFirstMonth: false,
    });
    await service.ensureBillingForActiveAthlete(
      "m1",
      { reactivating: true },
      manager as never,
    );
    const after = values.mock.calls.map((call) => (call[0] as { period?: string }).period);
    expect(after.some((period) => period === REGISTRATION_PERIOD || period?.startsWith("INSC-"))).toBe(
      false,
    );
  });
});
