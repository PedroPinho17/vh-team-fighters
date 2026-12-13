import { Inject } from "@nestjs/common";
import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Job } from "bullmq";
import { AUDIT_RETENTION_JOB, AUDIT_RETENTION_QUEUE } from "./audit-retention.constants";
import { AuditRetentionService } from "./audit-retention.service";

@Processor(AUDIT_RETENTION_QUEUE)
export class AuditRetentionProcessor extends WorkerHost {
  constructor(@Inject(AuditRetentionService) private readonly retention: AuditRetentionService) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name !== AUDIT_RETENTION_JOB) return;
    await this.retention.purge();
  }
}
