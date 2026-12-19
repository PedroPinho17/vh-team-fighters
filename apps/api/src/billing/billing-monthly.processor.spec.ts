import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BillingMonthlyProcessor } from "./billing-monthly.processor";
import { BILLING_MONTHLY_JOB } from "./billing-monthly.constants";

describe("BillingMonthlyProcessor", () => {
  const automation = {
    ensureAllMonthlyCharges: vi.fn(async () => ({ created: 0 })),
    getSettings: vi.fn(async () => ({ monthlyGenerateDay: 5 })),
  };
  const modules = { isEnabled: vi.fn() };
  const audit = { monthlyGenerationDone: vi.fn() };
  let processor: BillingMonthlyProcessor;

  const runOn = async (iso: string) => {
    vi.setSystemTime(new Date(iso));
    await processor.process({ name: BILLING_MONTHLY_JOB } as never);
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    modules.isEnabled.mockResolvedValue(true);
    automation.getSettings.mockResolvedValue({ monthlyGenerateDay: 5 });
    audit.monthlyGenerationDone.mockResolvedValue(false);
    processor = new BillingMonthlyProcessor(automation as never, modules as never, audit as never);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("skips when payments module is off", async () => {
    modules.isEnabled.mockResolvedValue(false);
    await runOn("2026-03-05T12:00:00Z");
    expect(automation.ensureAllMonthlyCharges).not.toHaveBeenCalled();
  });

  it("skips before the configured generate day", async () => {
    await runOn("2026-03-04T12:00:00Z");
    expect(automation.ensureAllMonthlyCharges).not.toHaveBeenCalled();
    expect(audit.monthlyGenerationDone).not.toHaveBeenCalled();
  });

  it("runs on the generate day (Lisbon date)", async () => {
    // 23:30 UTC on the 4th is already the 5th in Lisbon summer time.
    await runOn("2026-06-04T23:30:00Z");
    expect(audit.monthlyGenerationDone).toHaveBeenCalledWith("2026-06");
    expect(automation.ensureAllMonthlyCharges).toHaveBeenCalledWith(undefined, {});
  });

  it("catches up after the generate day when the month was not generated (API asleep that day)", async () => {
    await runOn("2026-03-09T12:00:00Z");
    expect(audit.monthlyGenerationDone).toHaveBeenCalledWith("2026-03");
    expect(automation.ensureAllMonthlyCharges).toHaveBeenCalledWith(undefined, {});
  });

  it("leaves a month alone once it was generated without failures (deleted charges stay deleted)", async () => {
    audit.monthlyGenerationDone.mockResolvedValue(true);
    await runOn("2026-03-09T12:00:00Z");
    expect(automation.ensureAllMonthlyCharges).not.toHaveBeenCalled();
  });

  it("ignores unrelated job names", async () => {
    await processor.process({ name: "other" } as never);
    expect(automation.ensureAllMonthlyCharges).not.toHaveBeenCalled();
  });
});
