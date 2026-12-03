import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AuditLog } from "@vh/database";
import { AuditService } from "./audit.service";

/** Shared billing infrastructure (audit trail). Imported by billing feature modules. */
@Module({
  imports: [TypeOrmModule.forFeature([AuditLog])],
  providers: [AuditService],
  exports: [AuditService],
})
export class BillingModule {}
