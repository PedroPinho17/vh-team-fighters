import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { BillingModule } from "../billing/billing.module";
import { PaymentsModule } from "../payments/payments.module";
import { EMAIL_REMINDERS_QUEUE } from "./reminders.constants";
import { RemindersController } from "./reminders.controller";
import { EmailRemindersProcessor } from "./reminders.processor";
import { RemindersScheduler } from "./reminders.scheduler";
import { RemindersService } from "./reminders.service";

@Module({
  imports: [
    BillingModule,
    PaymentsModule,
    BullModule.registerQueue({ name: EMAIL_REMINDERS_QUEUE }),
  ],
  controllers: [RemindersController],
  providers: [RemindersService, EmailRemindersProcessor, RemindersScheduler],
  exports: [RemindersService],
})
export class RemindersModule {}
