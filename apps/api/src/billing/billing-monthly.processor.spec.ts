import { beforeEach, describe, expect, it, vi } from "vitest";
import { BillingMonthlyProcessor } from "./billing-monthly.processor";
import { BILLING_MONTHLY_JOB } from "./billing-monthly.constants";

describe("BillingMonthlyProcessor", () => {
  const automation = { ensureAllMonthlyCharges: vi.fn(async () => ({ created: 0 })) };
  const modules = { isEnabled: vi.fn() };
  let processor: BillingMonthlyProcessor;

  beforeEach(() => {
    vi.clearAllMocks();
    processor = new BillingMonthlyProcessor(automation as never, modules as never);
  });

  it("skips when payments module is off", async () => {
    modules.isEnabled.mockResolvedValue(false);
    await processor.process({ name: BILLING_MONTHLY_JOB } as never);
    expect(automation.ensureAllMonthlyCharges).not.toHaveBeenCalled();
  });

  it("runs ensureAllMonthlyCharges when payments is on", async () => {
    modules.isEnabled.mockResolvedValue(true);
    await processor.process({ name: BILLING_MONTHLY_JOB } as never);
    expect(automation.ensureAllMonthlyCharges).toHaveBeenCalledWith(undefined, {});
  });

  it("ignores unrelated job names", async () => {
    modules.isEnabled.mockResolvedValue(true);
    await processor.process({ name: "other" } as never);
    expect(automation.ensureAllMonthlyCharges).not.toHaveBeenCalled();
  });
});
