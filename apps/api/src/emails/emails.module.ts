import { BullModule } from "@nestjs/bullmq";
import { Global, Module } from "@nestjs/common";
import { EMAIL_REMINDERS_QUEUE } from "../reminders/reminders.constants";
import { MediaModule } from "../media/media.module";
import { EmailsController } from "./emails.controller";
import { EmailsService } from "./emails.service";

/**
 * Editable emails. Global: every sender (reminders, enrollments, users, Better Auth via
 * the renderer registry) renders through EmailsService. Test emails use the mail queue.
 */
@Global()
@Module({
  imports: [BullModule.registerQueue({ name: EMAIL_REMINDERS_QUEUE }), MediaModule],
  controllers: [EmailsController],
  providers: [EmailsService],
  exports: [EmailsService],
})
export class EmailsModule {}
