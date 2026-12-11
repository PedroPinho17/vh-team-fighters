import { Global, Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { SmtpSettings } from "@vh/database";
import { BillingModule } from "../billing/billing.module";
import { RedisModule } from "../redis/redis.module";
import { SmtpController } from "./smtp.controller";
import { SmtpService } from "./smtp.service";

/** Super Admin SMTP settings + shared mail config loader (global for all senders). */
@Global()
@Module({
  imports: [TypeOrmModule.forFeature([SmtpSettings]), BillingModule, RedisModule],
  controllers: [SmtpController],
  providers: [SmtpService],
  exports: [SmtpService],
})
export class SmtpModule {}
