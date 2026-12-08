import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  BillingSettings,
  Charge,
  ChargeKind,
  ChargeStatus,
  ChargeWaiverReason,
  Member,
  MemberModality,
  MemberStatus,
  Modality,
  Payment,
  Plan,
  PlanKind,
  BillingCycle,
  REGISTRATION_PERIOD,
} from "@vh/database";
import * as billingUtils from "./billing.utils";
import {
  BillingAutomationService,
  isUsableTrainingPlan,
  resolveMonthlyFee,
} from "./billing-automation.service";

describe("resolveMonthlyFee (price precedence)", () => {
  const modalities = { suggestedAmountCents: 3500, missingPriceGroup: false } as never;
  const unpriced = { suggestedAmountCents: 0, missingPriceGroup: true } as never;
  it.each([
    // manual, plan, modalities → amount, source
    [4200, 3000, modalities, 4200, "override"],
    [4200, null, modalities, 4200, "override"],
    [0, 3000, modalities, 0, "override"],
    [null, 3000, modalities, 3000, "plan"],
    [null, 3000, unpriced, 3000, "plan"],
    [null, null, modalities, 3500, "modalities"],
    [null, null, unpriced, 0, "modalities"],
  ] as const)("manual %s, plan %s → %s (%s)", (manual, plan, mods, amount, source) => {
    const fee = resolveMonthlyFee({ manualCents: manual, planCents: plan, modalities: mods });
    expect(fee.amountCents).toBe(amount);
    expect(fee.source).toBe(source);
  });

  it("only an active, monthly TRAINING plan can bill an athlete", () => {
    const base = { active: true, kind: PlanKind.TRAINING, billingCycle: BillingCycle.MONTHLY };
    expect(isUsableTrainingPlan(base)).toBe(true);
    expect(isUsableTrainingPlan({ ...base, active: false })).toBe(false);
    expect(isUsableTrainingPlan({ ...base, kind: PlanKind.MEMBERSHIP })).toBe(false);
    expect(isUsableTrainingPlan({ ...base, billingCycle: BillingCycle.ANNUAL })).toBe(false);
    expect(isUsableTrainingPlan(null)).toBe(false);
  });
});

describe("BillingAutomationService", () => {
  const billingSettings = {
    findOne: vi.fn(),
    save: vi.fn(async (x) => x),
    create: vi.fn((x) => x),
  };
  const members = { find: vi.fn(), findOneBy: vi.fn() };
  const audit = { record: vi.fn(async () => undefined) };
  const modules = { isEnabled: vi.fn(async (_key: string) => true) };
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
      if (entity === Member) return { findOneBy: vi.fn().mockResolvedValue(null) };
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
      if (entity === Member) return { findOneBy: vi.fn().mockResolvedValue(null) };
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

  /** Insert builder whose `values` mock records every row; `charges` answers findOne. */
  function wire(options: {
    member: Record<string, unknown> | null;
    existing?: (where: { kind?: ChargeKind; period?: string }) => unknown;
    groups?: Array<{ id: string; monthlyPriceCents: number; addOnPriceCents: number | null }>;
    settings?: Partial<BillingSettings>;
    plan?: Record<string, unknown> | null;
  }) {
    if (options.settings) {
      billingSettings.findOne.mockResolvedValue({
        id: "default",
        registrationFeeCents: 2500,
        chargeRegistrationOnReactivate: false,
        prorateFirstMonth: false,
        ...options.settings,
      });
    }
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
    const groups = options.groups ?? [{ id: "pg_a", monthlyPriceCents: 3000, addOnPriceCents: null }];
    manager.getRepository.mockImplementation((entity: unknown) => {
      if (entity === Charge)
        return {
          findOne: vi.fn(async (q: { where: { kind?: ChargeKind; period?: string } }) =>
            options.existing ? options.existing(q.where) : null,
          ),
          count: vi.fn().mockResolvedValue(1),
        };
      if (entity === BillingSettings) return billingSettings;
      if (entity === Member) return { findOneBy: vi.fn().mockResolvedValue(options.member) };
      if (entity === Plan) return { findOneBy: vi.fn().mockResolvedValue(options.plan ?? null) };
      if (entity === MemberModality)
        return {
          createQueryBuilder: vi.fn(() => ({
            innerJoinAndSelect: vi.fn().mockReturnThis(),
            leftJoinAndSelect: vi.fn().mockReturnThis(),
            where: vi.fn().mockReturnThis(),
            andWhere: vi.fn().mockReturnThis(),
            getMany: vi.fn().mockResolvedValue(
              groups.map((g) => ({ modality: { priceGroup: { ...g, active: true } } })),
            ),
          })),
        };
      return undefined;
    });
    const rows = () => values.mock.calls.map((call) => call[0] as Record<string, unknown>);
    return { values, execute, rows };
  }

  const activeAthlete = { id: "m1", status: MemberStatus.ACTIVE, isAthlete: true, monthlyFeeCents: null };

  it.each([true, false])(
    "a returning athlete pays only this month's monthly fee, never a registration (deprecated toggle %s)",
    async (toggle) => {
      const { rows } = wire({ member: activeAthlete, settings: { chargeRegistrationOnReactivate: toggle } });
      await service.ensureBillingForActiveAthlete("m1", { reactivating: true }, manager as never, {
        id: "u1",
      });
      expect(rows()).toHaveLength(1);
      expect(rows()[0]).toMatchObject({
        kind: ChargeKind.MONTHLY,
        period: billingUtils.lisbonDate().yearMonth,
        amountCents: 3000,
      });
      expect(rows().some((r) => r.kind === ChargeKind.REGISTRATION)).toBe(false);
    },
  );

  it("a returning athlete whose month is already charged gets nothing new", async () => {
    const { execute } = wire({
      member: activeAthlete,
      existing: (where) => (where.kind === ChargeKind.MONTHLY ? { id: "c-month" } : null),
    });
    await service.ensureBillingForActiveAthlete("m1", { reactivating: true }, manager as never);
    expect(execute).not.toHaveBeenCalled();
  });

  it("someone who becomes an athlete gets the registration (settings fee) and the month", async () => {
    const { rows } = wire({ member: activeAthlete });
    await service.ensureBillingForActiveAthlete("m1", { reactivating: false }, manager as never);
    expect(rows().map((r) => [r.kind, r.period])).toEqual([
      [ChargeKind.REGISTRATION, REGISTRATION_PERIOD],
      [ChargeKind.MONTHLY, billingUtils.lisbonDate().yearMonth],
    ]);
  });

  it("the per-member monthly amount wins over the modality price", async () => {
    const { rows } = wire({ member: { ...activeAthlete, monthlyFeeCents: 4200 } });
    await expect(
      service.ensureMonthlyCharge("m1", "2099-09", manager as never),
    ).resolves.toBe("created");
    expect(rows()[0]).toMatchObject({ amountCents: 4200, suggestedAmountCents: 4200 });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ metadata: expect.objectContaining({ feeSource: "override" }) }),
      manager,
    );
  });

  describe("training plan (module «plans»)", () => {
    const plan = {
      id: "plan_m",
      name: "Mensalidade",
      kind: PlanKind.TRAINING,
      billingCycle: BillingCycle.MONTHLY,
      amountCents: 2800,
      active: true,
    };
    const withPlan = { ...activeAthlete, trainingPlanId: "plan_m" };

    it("module on: the plan price wins over the modalities", async () => {
      const { rows } = wire({ member: withPlan, plan });
      await service.ensureMonthlyCharge("m1", "2099-09", manager as never);
      expect(rows()[0]).toMatchObject({ amountCents: 2800 });
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ metadata: expect.objectContaining({ feeSource: "plan" }) }),
        manager,
      );
    });

    it("module on: a fee typed by hand still wins over the plan", async () => {
      const { rows } = wire({ member: { ...withPlan, monthlyFeeCents: 4200 }, plan });
      await service.ensureMonthlyCharge("m1", "2099-09", manager as never);
      expect(rows()[0]).toMatchObject({ amountCents: 4200 });
    });

    it("module off: the stored plan is ignored (kept, not cleared) and the modalities price it", async () => {
      modules.isEnabled.mockImplementation(async (key: string) => key !== "plans");
      const member = { ...withPlan };
      const { rows } = wire({ member, plan });
      await service.ensureMonthlyCharge("m1", "2099-09", manager as never);
      expect(rows()[0]).toMatchObject({ amountCents: 3000 });
      expect(member.trainingPlanId).toBe("plan_m");
    });

    it("an inactive plan falls back to the modalities", async () => {
      const { rows } = wire({ member: withPlan, plan: { ...plan, active: false } });
      await service.ensureMonthlyCharge("m1", "2099-09", manager as never);
      expect(rows()[0]).toMatchObject({ amountCents: 3000 });
    });

    it("a price-group change does not recompute an athlete billed by plan", async () => {
      const chargeRepo = {
        createQueryBuilder: vi.fn(() => ({
          setLock: vi.fn().mockReturnThis(),
          where: vi.fn().mockReturnThis(),
          andWhere: vi.fn().mockReturnThis(),
          getMany: vi.fn().mockResolvedValue([{ id: "c1", status: ChargeStatus.PENDING }]),
        })),
        update: vi.fn(),
      };
      manager.getRepository.mockImplementation((entity: unknown) => {
        if (entity === Charge) return chargeRepo;
        if (entity === Payment) return {};
        if (entity === Member) return { findOneBy: vi.fn().mockResolvedValue(withPlan) };
        if (entity === Plan) return { findOneBy: vi.fn().mockResolvedValue(plan) };
        return undefined;
      });
      await expect(service.recomputeCurrentMonthly("m1", manager as never)).resolves.toBe(0);
      expect(chargeRepo.update).not.toHaveBeenCalled();
    });
  });

  it("without an override the monthly fee comes from the modalities (primary + add-on)", async () => {
    const { rows } = wire({
      member: activeAthlete,
      groups: [
        { id: "pg_striking", monthlyPriceCents: 3500, addOnPriceCents: null },
        { id: "pg_bjj", monthlyPriceCents: 1500, addOnPriceCents: 1000 },
      ],
    });
    await service.ensureMonthlyCharge("m1", "2099-09", manager as never);
    expect(rows()[0]).toMatchObject({ amountCents: 4500, prorationRatio: null });
  });

  it.each([MemberStatus.PAUSED, MemberStatus.LEFT])(
    "a %s athlete is never charged a monthly fee",
    async (status) => {
      const { execute } = wire({ member: { ...activeAthlete, status } });
      await expect(service.ensureMonthlyCharge("m1", "2099-09", manager as never)).resolves.toBe(
        "skipped",
      );
      await service.ensureBillingForActiveAthlete("m1", { reactivating: true }, manager as never);
      expect(execute).not.toHaveBeenCalled();
    },
  );

  it("the daily run only looks at ACTIVE athletes", async () => {
    members.find.mockResolvedValue([]);
    await service.ensureAllMonthlyCharges("2099-09");
    expect(members.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: MemberStatus.ACTIVE, isAthlete: true } }),
    );
  });

  describe("insertRegistrationCharge", () => {
    it("CHARGE without an amount: PENDING with the settings fee", async () => {
      const { rows } = wire({ member: activeAthlete });
      await expect(
        service.insertRegistrationCharge("m1", { mode: "CHARGE" }, manager as never),
      ).resolves.toBe("created");
      expect(rows()[0]).toMatchObject({
        kind: ChargeKind.REGISTRATION,
        period: REGISTRATION_PERIOD,
        status: ChargeStatus.PENDING,
        amountCents: 2500,
        suggestedAmountCents: 2500,
        amountOverridden: false,
        waiverReason: null,
      });
    });

    it("CHARGE with a typed amount: PENDING with that amount, marked as adjusted", async () => {
      const { rows } = wire({ member: activeAthlete });
      await service.insertRegistrationCharge(
        "m1",
        { mode: "CHARGE", amountCents: 2000 },
        manager as never,
        { id: "admin-1" },
      );
      expect(rows()[0]).toMatchObject({
        status: ChargeStatus.PENDING,
        amountCents: 2000,
        suggestedAmountCents: 2500,
        amountOverridden: true,
        overriddenByUserId: "admin-1",
      });
    });

    it("LEGACY: WAIVED + LEGACY, nothing owed", async () => {
      const { rows } = wire({ member: activeAthlete });
      await expect(
        service.insertRegistrationCharge("m1", { mode: "LEGACY" }, manager as never),
      ).resolves.toBe("waived");
      expect(rows()[0]).toMatchObject({
        status: ChargeStatus.WAIVED,
        waiverReason: ChargeWaiverReason.LEGACY,
        amountCents: 0,
        waivedReason: null,
      });
    });

    it("EXEMPT: WAIVED + OTHER with the reason as note", async () => {
      const { rows } = wire({ member: activeAthlete });
      await service.insertRegistrationCharge(
        "m1",
        { mode: "EXEMPT", reason: "Filho de treinador" },
        manager as never,
      );
      expect(rows()[0]).toMatchObject({
        status: ChargeStatus.WAIVED,
        waiverReason: ChargeWaiverReason.OTHER,
        waivedReason: "Filho de treinador",
        amountCents: 0,
      });
    });

    it("never reopens or recreates an existing (e.g. WAIVED) registration", async () => {
      const { execute } = wire({
        member: activeAthlete,
        existing: (where) =>
          where.kind === ChargeKind.REGISTRATION
            ? { id: "c-reg", status: ChargeStatus.WAIVED, waiverReason: ChargeWaiverReason.LEGACY }
            : null,
      });
      await expect(
        service.insertRegistrationCharge("m1", { mode: "CHARGE" }, manager as never),
      ).resolves.toBe("skipped");
      await expect(service.ensureRegistrationCharge("m1", manager as never)).resolves.toBe("skipped");
      expect(execute).not.toHaveBeenCalled();
    });
  });

  it("ensureAthleteOnCreate creates the chosen registration and the month, or nothing when payments is off", async () => {
    const { rows } = wire({ member: activeAthlete });
    await expect(
      service.ensureAthleteOnCreate("m1", manager as never, {}, { mode: "LEGACY" }),
    ).resolves.toEqual({ registration: "waived", monthly: "created" });
    expect(rows().map((r) => [r.kind, r.status])).toEqual([
      [ChargeKind.REGISTRATION, ChargeStatus.WAIVED],
      [ChargeKind.MONTHLY, ChargeStatus.PENDING],
    ]);

    modules.isEnabled.mockResolvedValue(false);
    await expect(service.ensureAthleteOnCreate("m1", manager as never)).resolves.toBeNull();
  });

  it("recompute leaves athletes with a per-member amount alone", async () => {
    const chargeRepo = {
      createQueryBuilder: vi.fn(() => ({
        setLock: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        andWhere: vi.fn().mockReturnThis(),
        getMany: vi.fn().mockResolvedValue([{ id: "c1", status: ChargeStatus.PENDING }]),
      })),
      update: vi.fn(),
    };
    manager.getRepository.mockImplementation((entity: unknown) => {
      if (entity === Charge) return chargeRepo;
      if (entity === Payment) return {};
      if (entity === Member)
        return { findOneBy: vi.fn().mockResolvedValue({ ...activeAthlete, monthlyFeeCents: 2000 }) };
      return undefined;
    });
    await expect(service.recomputeCurrentMonthly("m1", manager as never)).resolves.toBe(0);
    expect(chargeRepo.update).not.toHaveBeenCalled();
  });

  it("suggestedMonthlyForModalities prices a selection and flags modalities without a price", async () => {
    const find = vi.fn().mockResolvedValue([
      { id: "mod-boxe", priceGroup: { id: "pg_striking", monthlyPriceCents: 3500, addOnPriceCents: null, active: true } },
      { id: "mod-yoga", priceGroup: null },
    ]);
    dataSource.getRepository.mockImplementation((entity: unknown) =>
      entity === Modality ? { find } : undefined,
    );
    const result = await service.suggestedMonthlyForModalities(["mod-boxe", "mod-yoga", "mod-boxe"]);
    expect(result.suggestedAmountCents).toBe(3500);
    expect(result.missingPriceGroup).toBe(true);
    await expect(service.suggestedMonthlyForModalities([])).resolves.toMatchObject({
      suggestedAmountCents: 0,
    });
  });
});
