import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { BillingModule } from "../billing/billing.module";
import { MediaModule } from "../media/media.module";
import { ModulesModule } from "../modules/modules.module";
import { PdfModule } from "../pdf";
import { EMAIL_REMINDERS_QUEUE } from "../reminders/reminders.constants";
import { PaymentReceiptService } from "./payment-receipt.service";
import { PaymentsController } from "./payments.controller";
import { PaymentsService } from "./payments.service";

@Module({
  imports: [
    BillingModule,
    ModulesModule,
    MediaModule,
    PdfModule,
    BullModule.registerQueue({ name: EMAIL_REMINDERS_QUEUE }),
  ],
  controllers: [PaymentsController],
  providers: [PaymentsService, PaymentReceiptService],
  exports: [PaymentsService, PaymentReceiptService],
})
export class PaymentsModule {}
