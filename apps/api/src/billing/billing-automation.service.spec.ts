import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  BillingSettings,
  Charge,
  ChargeKind,
  ChargeStatus,
  MemberModality,
  REGISTRATION_PERIOD,
} from "@vh/database";
import * as periodPayment from "../members/period-payment";
import { BillingAutomationService } from "./billing-automation.service";

describe("BillingAutomationService", () => {
  const billingSettings = {
    findOne: vi.fn(),
    save: vi.fn(async (x) => x),
    create: vi.fn((x) => x),
  };
  const members = { find: vi.fn() };
  const audit = { record: vi.fn(async () => undefined) };
  const dataSource = {
    transaction: vi.fn(),
    getRepository: vi.fn(),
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
    service = new BillingAutomationService(
      dataSource as never,
      billingSettings as never,
      members as never,
      audit as never,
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

  it("ensureRegistrationCharge is idempotent", async () => {
    const chargeRepo = {
      findOne: vi
        .fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: "existing" }),
      save: vi.fn(async (x) => ({ id: "c1", ...x })),
      create: vi.fn((x) => x),
    };
    const manager = {
      getRepository: vi.fn((entity: unknown) => {
        if (entity === Charge) return chargeRepo;
        if (entity === BillingSettings) return billingSettings;
        return undefined;
      }),
    };

    const first = await service.ensureRegistrationCharge("m1", manager as never, {});
    const second = await service.ensureRegistrationCharge("m1", manager as never, {});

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

  it("recomputeCurrentMonthly keeps overridden amounts", async () => {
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
      find: vi.fn().mockResolvedValue([charge]),
      save: vi.fn(async (x) => x),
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
                monthlyPriceCents: 3500,
                addOnPriceCents: null,
                active: true,
              },
            },
          },
        ]),
      })),
    };
    const manager = {
      getRepository: vi.fn((entity: unknown) => {
        if (entity === Charge) return chargeRepo;
        if (entity === MemberModality) return mmRepo;
        return undefined;
      }),
    };

    vi.spyOn(periodPayment, "lisbonYearMonth").mockReturnValue("2099-01");

    await service.recomputeCurrentMonthly("m1", manager as never);

    expect(charge.suggestedAmountCents).toBe(3500);
    expect(charge.amountCents).toBe(2800);
  });
});