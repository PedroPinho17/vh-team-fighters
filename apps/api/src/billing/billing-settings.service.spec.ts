import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConflictException, NotFoundException } from "@nestjs/common";
import { Modality, PriceGroup } from "@vh/database";
import { QueryFailedError } from "typeorm";
import { BillingSettingsService } from "./billing-settings.service";
import { RemindersScheduler } from "../reminders/reminders.scheduler";

function uniqueViolation() {
  return new QueryFailedError("insert", [], { code: "23505" } as never);
}

describe("BillingSettingsService", () => {
  const settings = { findOne: vi.fn(), save: vi.fn(async (x) => x) };
  const priceGroups = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(async (x) => ({ id: "pg1", ...x })),
    create: vi.fn((x) => x),
    delete: vi.fn(async () => ({ affected: 1 })),
    createQueryBuilder: vi.fn(),
  };
  const modalities = { findOneBy: vi.fn(), count: vi.fn(), save: vi.fn(async (x) => x) };
  const automation = {
    getSettings: vi.fn(),
    recomputeAthletesForPriceGroup: vi.fn(async () => 1),
    recomputeCurrentMonthly: vi.fn(async () => 1),
  };
  const audit = { record: vi.fn(async () => undefined) };
  const modules = { isEnabled: vi.fn(async () => true) };
  const manager = {
    getRepository: vi.fn((entity: unknown) => {
      if (entity === PriceGroup) return priceGroups;
      if (entity === Modality) return modalities;
      return settings;
    }),
    query: vi.fn(async () => [] as Array<{ memberId: string }>),
  };
  const dataSource = {
    transaction: vi.fn(async (fn: (m: unknown) => unknown) => fn(manager)),
  };

  let service: BillingSettingsService;

  beforeEach(() => {
    vi.clearAllMocks();
    modules.isEnabled.mockResolvedValue(true);
    priceGroups.createQueryBuilder.mockReturnValue({
      select: vi.fn().mockReturnValue({ getRawOne: vi.fn().mockResolvedValue({ max: null }) }),
    });
    automation.getSettings.mockResolvedValue({
      id: "default",
      registrationFeeCents: 2500,
      chargeRegistrationOnReactivate: false,
      prorateFirstMonth: false,
      monthlyDueDay: 8,
      monthlyGenerateDay: 1,
      graceDaysBeforeOverdue: 0,
      daysBeforeDueReminder: 3,
      daysAfterOverdueReminder: 1,
      paymentInstructions: null,
      whatsappGroupName: null,
      updatedAt: new Date(),
    });
    service = new BillingSettingsService(
      settings as never,
      priceGroups as never,
      modalities as never,
      dataSource as never,
      modules as never,
      automation as never,
      audit as never,
    );
  });

  it("createPriceGroup audits and maps duplicate name to 409", async () => {
    const saved = await service.createPriceGroup(
      { name: "Novo", monthlyPriceCents: 1000 },
      { id: "u1" },
    );
    expect(saved).toMatchObject({ name: "Novo" });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "PRICE_GROUP_CREATED" }),
      manager,
    );

    dataSource.transaction.mockRejectedValueOnce(uniqueViolation());
    await expect(
      service.createPriceGroup({ name: "Dup", monthlyPriceCents: 1000 }),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof ConflictException &&
        String((err as ConflictException).message).includes("Já existe um grupo com esse nome"),
    );
  });

  it("patchPriceGroup recomputes athletes when price changes", async () => {
    priceGroups.findOneBy.mockResolvedValue({
      id: "pg1",
      name: "Striking",
      monthlyPriceCents: 3500,
      addOnPriceCents: null,
      sortOrder: 1,
      active: true,
      amountPendingConfirmation: false,
    });
    await service.patchPriceGroup("pg1", { monthlyPriceCents: 4000 }, { id: "u1" });
    expect(automation.recomputeAthletesForPriceGroup).toHaveBeenCalledWith("pg1", manager, {
      id: "u1",
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "PRICE_GROUP_UPDATED" }),
      manager,
    );
  });

  it("deletePriceGroup blocks when modalities use the group", async () => {
    priceGroups.findOneBy.mockResolvedValue({ id: "pg1", name: "X", monthlyPriceCents: 1 });
    modalities.count.mockResolvedValue(2);
    await expect(service.deletePriceGroup("pg1")).rejects.toBeInstanceOf(ConflictException);
    expect(priceGroups.delete).not.toHaveBeenCalled();
  });

  it("deletePriceGroup 404 when missing", async () => {
    priceGroups.findOneBy.mockResolvedValue(null);
    await expect(service.deletePriceGroup("ghost")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("putSettings audits before/after", async () => {
    await service.putSettings(
      {
        registrationFeeCents: 3000,
        chargeRegistrationOnReactivate: true,
        prorateFirstMonth: true,
        monthlyDueDay: 8,
        monthlyGenerateDay: 1,
        graceDaysBeforeOverdue: 0,
        daysBeforeDueReminder: 3,
        daysAfterOverdueReminder: 1,
      },
      { id: "u1" },
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "BILLING_SETTINGS_UPDATED",
        metadata: expect.objectContaining({
          before: expect.any(Object),
          after: expect.objectContaining({ registrationFeeCents: 3000 }),
        }),
      }),
      manager,
    );
  });

  it("putSettings keeps the WhatsApp group name when omitted, trims it and clears it when empty", async () => {
    const base = {
      registrationFeeCents: 2500,
      chargeRegistrationOnReactivate: false,
      prorateFirstMonth: false,
      monthlyDueDay: 8,
      monthlyGenerateDay: 1,
      graceDaysBeforeOverdue: 0,
      daysBeforeDueReminder: 3,
      daysAfterOverdueReminder: 1,
    };
    const first = await service.putSettings({ ...base, whatsappGroupName: "  VH Atletas  " }, {});
    expect(first.whatsappGroupName).toBe("VH Atletas");
    const kept = await service.putSettings(base, {});
    expect(kept.whatsappGroupName).toBe("VH Atletas");
    const cleared = await service.putSettings({ ...base, whatsappGroupName: "" }, {});
    expect(cleared.whatsappGroupName).toBeNull();
  });

  describe("reminder send time", () => {
    const base = {
      registrationFeeCents: 2500,
      chargeRegistrationOnReactivate: false,
      prorateFirstMonth: false,
      monthlyDueDay: 8,
      monthlyGenerateDay: 1,
      graceDaysBeforeOverdue: 0,
      daysBeforeDueReminder: 3,
      daysAfterOverdueReminder: 1,
    };
    const syncSchedule = vi.fn(async () => undefined);
    const moduleRef = { get: vi.fn(() => ({ syncSchedule })) };
    const withRef = () =>
      new BillingSettingsService(
        settings as never,
        priceGroups as never,
        modalities as never,
        dataSource as never,
        modules as never,
        automation as never,
        audit as never,
        moduleRef as never,
      );

    it("returns 09:00 when the row has no time yet", async () => {
      expect((await service.getSettings()).reminderSendTime).toBe("09:00");
    });

    it("saves the new time, audits it and moves the daily job after the commit", async () => {
      const out = await withRef().putSettings({ ...base, reminderSendTime: "18:30" }, {});
      expect(out.reminderSendTime).toBe("18:30");
      expect(moduleRef.get).toHaveBeenCalledWith(RemindersScheduler, { strict: false });
      expect(syncSchedule).toHaveBeenCalledWith("18:30");
      const metadata = (audit.record.mock.calls.at(-1) as unknown as [{ metadata: { before: object; after: object } }])[0].metadata;
      expect(metadata.before).toMatchObject({ reminderSendTime: "09:00" });
      expect(metadata.after).toMatchObject({ reminderSendTime: "18:30" });
    });

    it("leaves the job alone when the time is not sent", async () => {
      await withRef().putSettings(base, {});
      expect(syncSchedule).not.toHaveBeenCalled();
    });

    it("still saves when the scheduler is not in the app", async () => {
      moduleRef.get.mockImplementationOnce(() => {
        throw new Error("not found");
      });
      const out = await withRef().putSettings({ ...base, reminderSendTime: "07:05" }, {});
      expect(out.reminderSendTime).toBe("07:05");
      const plain = await service.putSettings({ ...base, reminderSendTime: "07:10" }, {});
      expect(plain.reminderSendTime).toBe("07:10");
    });
  });

  it("collects athletes before clearing a modality price group, then recomputes them", async () => {
    modalities.findOneBy.mockResolvedValue({ id: "mod1", priceGroupId: "pg_old" });
    let saved = false;
    modalities.save.mockImplementation(async (row) => {
      saved = true;
      return row;
    });
    manager.query.mockImplementation(async () => {
      expect(saved).toBe(false);
      return [{ memberId: "m1" }];
    });
    await service.patchModalityPriceGroup("mod1", { priceGroupId: null }, { id: "u1", role: "ADMIN" });
    expect(saved).toBe(true);
    expect(automation.recomputeCurrentMonthly).toHaveBeenCalledWith("m1", manager, {
      id: "u1",
      role: "ADMIN",
    });
    expect(automation.recomputeAthletesForPriceGroup).not.toHaveBeenCalled();
  });
});
