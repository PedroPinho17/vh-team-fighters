import { Module } from "@nestjs/common";
import { BillingModule } from "../billing/billing.module";
import { ModulesModule } from "../modules/modules.module";
import { PdfModule } from "../pdf";
import { RegistrationsController } from "./registrations.controller";
import { RegistrationsService } from "./registrations.service";

@Module({
  imports: [BillingModule, ModulesModule, PdfModule],
  controllers: [RegistrationsController],
  providers: [RegistrationsService],
  exports: [RegistrationsService],
})
export class RegistrationsModule {}
