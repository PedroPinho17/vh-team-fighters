import { describe, expect, it, vi } from "vitest";
import { RemindersScheduler } from "./reminders.scheduler";
import { REMINDERS_DAILY_JOB, REMINDERS_SCHEDULER_ID } from "./reminders.constants";

describe("RemindersScheduler", () => {
  it("registers one daily 09:00 Europe/Lisbon scheduler", async () => {
    const upsertJobScheduler = vi.fn(async () => undefined);
    const queue = { upsertJobScheduler, add: vi.fn() };
    await new RemindersScheduler(queue as never).onModuleInit();
    expect(upsertJobScheduler).toHaveBeenCalledTimes(1);
    expect(upsertJobScheduler).toHaveBeenCalledWith(
      REMINDERS_SCHEDULER_ID,
      { pattern: "0 9 * * *", tz: "Europe/Lisbon" },
      { name: REMINDERS_DAILY_JOB, data: {} },
    );
    expect(queue.add).not.toHaveBeenCalled();
  });

  it("falls back to a repeatable job when upsertJobScheduler is missing", async () => {
    const add = vi.fn(async () => undefined);
    await new RemindersScheduler({ add } as never).onModuleInit();
    expect(add).toHaveBeenCalledWith(
      REMINDERS_DAILY_JOB,
      {},
      expect.objectContaining({
        jobId: REMINDERS_SCHEDULER_ID,
        repeat: { pattern: "0 9 * * *", tz: "Europe/Lisbon" },
      }),
    );
  });

  it("never stops the API when Redis refuses the registration", async () => {
    const upsertJobScheduler = vi.fn(async () => {
      throw new Error("redis down");
    });
    await expect(new RemindersScheduler({ upsertJobScheduler } as never).onModuleInit()).resolves.toBeUndefined();
  });
});
