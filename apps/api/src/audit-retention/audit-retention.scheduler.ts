import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { Queue } from "bullmq";
import {
  AUDIT_RETENTION_CRON,
  AUDIT_RETENTION_JOB,
  AUDIT_RETENTION_QUEUE,
  AUDIT_RETENTION_SCHEDULER_ID,
  resolveAuditRetentionMonths,
} from "./audit-retention.constants";

/** Registers the daily AuditLog purge (03:30 Europe/Lisbon). */
@Injectable()
export class AuditRetentionScheduler implements OnModuleInit {
  private readonly logger = new Logger(AuditRetentionScheduler.name);

  constructor(@InjectQueue(AUDIT_RETENTION_QUEUE) private readonly queue: Queue) {}

  async onModuleInit(): Promise<void> {
    // An invalid value must stop the start-up, not be silently replaced.
    const months = resolveAuditRetentionMonths();
    try {
      await this.queue.upsertJobScheduler(
        AUDIT_RETENTION_SCHEDULER_ID,
        { pattern: AUDIT_RETENTION_CRON, tz: "Europe/Lisbon" },
        { name: AUDIT_RETENTION_JOB, data: {} },
      );
      this.logger.log(`Audit retention scheduler registered (${AUDIT_RETENTION_CRON}, ${months} meses)`);
    } catch (error) {
      this.logger.warn(
        `Could not register audit retention scheduler: ${error instanceof Error ? error.message : error}`,
      );
    }
  }
}
