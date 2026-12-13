import { describe, expect, it, vi } from "vitest";
import {
  AUDIT_RETENTION_CRON,
  AUDIT_RETENTION_JOB,
  AUDIT_RETENTION_SCHEDULER_ID,
  resolveAuditRetentionMonths,
} from "./audit-retention.constants";
import { AuditRetentionProcessor } from "./audit-retention.processor";
import { AuditRetentionScheduler } from "./audit-retention.scheduler";
import { AuditRetentionService } from "./audit-retention.service";

describe("resolveAuditRetentionMonths", () => {
  it("defaults to 24 months", () => {
    expect(resolveAuditRetentionMonths(undefined)).toBe(24);
    expect(resolveAuditRetentionMonths("  ")).toBe(24);
  });

  it("accepts 1..120", () => {
    expect(resolveAuditRetentionMonths("1")).toBe(1);
    expect(resolveAuditRetentionMonths(" 36 ")).toBe(36);
    expect(resolveAuditRetentionMonths("120")).toBe(120);
  });

  it.each(["0", "121", "12.5", "doze", "-3"])("rejects %s", (raw) => {
    expect(() => resolveAuditRetentionMonths(raw)).toThrow(/AUDIT_LOG_RETENTION_MONTHS/);
  });
});

describe("AuditRetentionService", () => {
  it("deletes entries older than N months and audits the count", async () => {
    const query = vi.fn(async () => [{ id: "a" }, { id: "b" }]);
    const record = vi.fn();
    const service = new AuditRetentionService({ query } as never, { record } as never);
    await expect(service.purge(6)).resolves.toEqual({ deleted: 2, months: 6 });
    expect(query).toHaveBeenCalledWith(expect.stringContaining(`DELETE FROM "AuditLog"`), [6]);
    expect(record).toHaveBeenCalledWith({
      action: "AUDIT_LOG_PURGED",
      entityType: "AuditLog",
      metadata: { deleted: 2, months: 6 },
    });
  });

  it("writes nothing when nothing was old enough", async () => {
    const record = vi.fn();
    const service = new AuditRetentionService({ query: vi.fn(async () => []) } as never, { record } as never);
    await expect(service.purge(24)).resolves.toEqual({ deleted: 0, months: 24 });
    expect(record).not.toHaveBeenCalled();
  });
});

describe("AuditRetentionProcessor", () => {
  it("purges on its own job only", async () => {
    const purge = vi.fn();
    const processor = new AuditRetentionProcessor({ purge } as never);
    await processor.process({ name: "other" } as never);
    expect(purge).not.toHaveBeenCalled();
    await processor.process({ name: AUDIT_RETENTION_JOB } as never);
    expect(purge).toHaveBeenCalledTimes(1);
  });
});

describe("AuditRetentionScheduler", () => {
  it("registers the daily Lisbon job", async () => {
    const upsertJobScheduler = vi.fn(async () => undefined);
    await new AuditRetentionScheduler({ upsertJobScheduler } as never).onModuleInit();
    expect(upsertJobScheduler).toHaveBeenCalledWith(
      AUDIT_RETENTION_SCHEDULER_ID,
      { pattern: AUDIT_RETENTION_CRON, tz: "Europe/Lisbon" },
      { name: AUDIT_RETENTION_JOB, data: {} },
    );
  });

  it("a Redis failure only warns", async () => {
    const upsertJobScheduler = vi.fn(async () => {
      throw new Error("redis down");
    });
    await expect(new AuditRetentionScheduler({ upsertJobScheduler } as never).onModuleInit()).resolves.toBeUndefined();
  });

  it("an invalid retention stops the start-up", async () => {
    const before = process.env.AUDIT_LOG_RETENTION_MONTHS;
    process.env.AUDIT_LOG_RETENTION_MONTHS = "0";
    try {
      await expect(
        new AuditRetentionScheduler({ upsertJobScheduler: vi.fn() } as never).onModuleInit(),
      ).rejects.toThrow(/AUDIT_LOG_RETENTION_MONTHS/);
    } finally {
      if (before === undefined) delete process.env.AUDIT_LOG_RETENTION_MONTHS;
      else process.env.AUDIT_LOG_RETENTION_MONTHS = before;
    }
  });
});
