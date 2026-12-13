import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { BillingModule } from "../billing/billing.module";
import { AUDIT_RETENTION_QUEUE } from "./audit-retention.constants";
import { AuditRetentionProcessor } from "./audit-retention.processor";
import { AuditRetentionScheduler } from "./audit-retention.scheduler";
import { AuditRetentionService } from "./audit-retention.service";

@Module({
  imports: [BillingModule, BullModule.registerQueue({ name: AUDIT_RETENTION_QUEUE })],
  providers: [AuditRetentionService, AuditRetentionProcessor, AuditRetentionScheduler],
  exports: [AuditRetentionService],
})
export class AuditRetentionModule {}
