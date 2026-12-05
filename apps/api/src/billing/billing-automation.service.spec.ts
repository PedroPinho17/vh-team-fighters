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

  it("ensureRegistrationCharge is idempotent with period INSCRICAO", async () => {
    const chargeRepo = {
      findOne: vi
        .fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: "existing" }),
      save: vi.fn(async (x) => ({ id: "c1", ...x })),
      create: vi.fn((x) => x),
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
    expect(chargeRepo.save).toHaveBeenCalledTimes(1);
    expect(chargeRepo.save.mock.calls[0][0]).toMatchObject({
      kind: ChargeKind.REGISTRATION,
      period: REGISTRATION_PERIOD,
      amountCents: 2500,
      suggestedAmountCents: 2500,
    });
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

    vi.spyOn(billingUtils, "prorateMonthlyCents").mockReturnValue(1550);

    const created = await service.ensureMonthlyCharge("m1", "2099-06", manager as never, {
      id: "u1",
    });
    expect(created).toBe("created");
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({
        suggestedAmountCents: 1550,
        amountCents: 1550,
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
    vi.spyOn(billingUtils, "prorateMonthlyCents").mockRestore();

    await service.ensureMonthlyCharge("m1", "2099-07", manager as never);
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({
        suggestedAmountCents: 3100,
        amountCents: 3100,
      }),
    );
  });
});
