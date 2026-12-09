import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { BillingModule } from "../billing/billing.module";
import { ModulesModule } from "../modules/modules.module";
import { PUSH_QUEUE } from "../push/push.constants";
import { PushModule } from "../push/push.module";
import { EMAIL_REMINDERS_QUEUE } from "../reminders/reminders.constants";
import { NotificationsController } from "./notifications.controller";
import { NotificationsService } from "./notifications.service";

/**
 * Emails go to the reminders queue (its worker lives in RemindersModule); «Notificação na app»
 * goes to the push queue (worker in PushModule).
 */
@Module({
  imports: [
    BillingModule,
    ModulesModule,
    PushModule,
    BullModule.registerQueue({ name: EMAIL_REMINDERS_QUEUE }, { name: PUSH_QUEUE }),
  ],
  controllers: [NotificationsController],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
