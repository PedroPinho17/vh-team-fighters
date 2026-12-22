import { describe, expect, it, vi } from "vitest";
import { normaliseSendTime, RemindersScheduler, sendTimeToCron } from "./reminders.scheduler";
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

  it("uses the send time saved in BillingSettings", async () => {
    const upsertJobScheduler = vi.fn(async () => undefined);
    const billing = { getSettings: vi.fn(async () => ({ reminderSendTime: "18:45" })) };
    await new RemindersScheduler({ upsertJobScheduler } as never, billing as never).onModuleInit();
    expect(upsertJobScheduler).toHaveBeenCalledWith(
      REMINDERS_SCHEDULER_ID,
      { pattern: "45 18 * * *", tz: "Europe/Lisbon" },
      { name: REMINDERS_DAILY_JOB, data: {} },
    );
  });

  it("falls back to 09:00 when the saved time is invalid or cannot be read", async () => {
    const upsertJobScheduler = vi.fn(async () => undefined);
    const bad = { getSettings: vi.fn(async () => ({ reminderSendTime: "25:00" })) };
    await new RemindersScheduler({ upsertJobScheduler } as never, bad as never).onModuleInit();
    const down = { getSettings: vi.fn(async () => Promise.reject(new Error("db down"))) };
    await new RemindersScheduler({ upsertJobScheduler } as never, down as never).onModuleInit();
    const patterns = (upsertJobScheduler.mock.calls as unknown as Array<[string, { pattern: string }]>).map((c) => c[1].pattern);
    expect(patterns).toEqual(["0 9 * * *", "0 9 * * *"]);
  });

  it("syncSchedule moves the job to a new hour", async () => {
    const upsertJobScheduler = vi.fn(async () => undefined);
    await new RemindersScheduler({ upsertJobScheduler } as never).syncSchedule("07:05");
    expect(upsertJobScheduler).toHaveBeenCalledWith(
      REMINDERS_SCHEDULER_ID,
      { pattern: "5 7 * * *", tz: "Europe/Lisbon" },
      { name: REMINDERS_DAILY_JOB, data: {} },
    );
  });

  it("converts HH:MM to a cron, with 09:00 as the fallback", () => {
    expect(sendTimeToCron("09:00")).toBe("0 9 * * *");
    expect(sendTimeToCron("09:30")).toBe("30 9 * * *");
    expect(sendTimeToCron(" 23:59 ")).toBe("59 23 * * *");
    expect(sendTimeToCron("00:00")).toBe("0 0 * * *");
    for (const bad of ["24:00", "9:00", "12:60", "", null, undefined, "ab:cd"]) expect(sendTimeToCron(bad)).toBe("0 9 * * *");
    expect(normaliseSendTime("18:00")).toBe("18:00");
    expect(normaliseSendTime("x")).toBe("09:00");
  });

  it("never stops the API when Redis refuses the registration", async () => {
    const upsertJobScheduler = vi.fn(async () => {
      throw new Error("redis down");
    });
    await expect(new RemindersScheduler({ upsertJobScheduler } as never).onModuleInit()).resolves.toBeUndefined();
  });
});
