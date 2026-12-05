import { beforeEach, describe, expect, it, vi } from "vitest";
import { BillingMonthlyScheduler } from "./billing-monthly.scheduler";
import {
  BILLING_MONTHLY_JOB,
  BILLING_MONTHLY_SCHEDULER_ID,
} from "./billing-monthly.constants";

describe("BillingMonthlyScheduler", () => {
  it("registers a single upsertJobScheduler with Europe/Lisbon", async () => {
    const upsertJobScheduler = vi.fn(async () => undefined);
    const queue = { upsertJobScheduler, add: vi.fn() };
    const scheduler = new BillingMonthlyScheduler(queue as never);
    await scheduler.onModuleInit();
    expect(upsertJobScheduler).toHaveBeenCalledTimes(1);
    expect(upsertJobScheduler).toHaveBeenCalledWith(
      BILLING_MONTHLY_SCHEDULER_ID,
      { pattern: "0 6 * * *", tz: "Europe/Lisbon" },
      { name: BILLING_MONTHLY_JOB, data: {} },
    );
    expect(queue.add).not.toHaveBeenCalled();
  });

  it("falls back to queue.add when upsertJobScheduler is missing", async () => {
    const add = vi.fn(async () => undefined);
    const queue = { add };
    const scheduler = new BillingMonthlyScheduler(queue as never);
    await scheduler.onModuleInit();
    expect(add).toHaveBeenCalledWith(
      BILLING_MONTHLY_JOB,
      {},
      expect.objectContaining({
        jobId: BILLING_MONTHLY_SCHEDULER_ID,
        repeat: { pattern: "0 6 * * *", tz: "Europe/Lisbon" },
      }),
    );
  });
});
