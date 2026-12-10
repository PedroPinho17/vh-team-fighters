import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { BillingModule } from "../billing/billing.module";
import { PdfModule } from "../pdf";
import { EMAIL_REMINDERS_QUEUE } from "../reminders/reminders.constants";
import { ChargesController } from "./charges.controller";
import { ChargesService } from "./charges.service";

@Module({
  imports: [
    BillingModule,
    PdfModule,
    BullModule.registerQueue({ name: EMAIL_REMINDERS_QUEUE }),
  ],
  controllers: [ChargesController],
  providers: [ChargesService],
  exports: [ChargesService],
})
export class ChargesModule {}
