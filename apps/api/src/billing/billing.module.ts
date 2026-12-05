import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { TypeOrmModule } from "@nestjs/typeorm";
import {
  AuditLog,
  BillingSettings,
  Member,
  Modality,
  PriceGroup,
} from "@vh/database";
import { ModulesModule } from "../modules/modules.module";
import { AuditService } from "./audit.service";
import { BillingAutomationService } from "./billing-automation.service";
import { BillingMonthlyProcessor } from "./billing-monthly.processor";
import { BillingMonthlyScheduler } from "./billing-monthly.scheduler";
import { BILLING_MONTHLY_QUEUE } from "./billing-monthly.constants";
import { BillingSettingsController } from "./billing-settings.controller";
import { BillingSettingsService } from "./billing-settings.service";

/** Shared billing infrastructure, automation, settings and scheduled jobs. */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      AuditLog,
      BillingSettings,
      PriceGroup,
      Modality,
      Member,
    ]),
    ModulesModule,
    BullModule.registerQueue({ name: BILLING_MONTHLY_QUEUE }),
  ],
  controllers: [BillingSettingsController],
  providers: [
    AuditService,
    BillingAutomationService,
    BillingSettingsService,
    BillingMonthlyProcessor,
    BillingMonthlyScheduler,
  ],
  exports: [AuditService, BillingAutomationService, BillingSettingsService],
})
export class BillingModule {}