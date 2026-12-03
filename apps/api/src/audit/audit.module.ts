import { Module } from "@nestjs/common";
import { BillingModule } from "../billing/billing.module";
import { AuditController } from "./audit.controller";

@Module({
  imports: [BillingModule],
  controllers: [AuditController],
})
export class AuditModule {}
