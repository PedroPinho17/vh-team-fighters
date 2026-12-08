import { Module } from "@nestjs/common";
import { BillingModule } from "../billing/billing.module";
import { ModulesModule } from "../modules/modules.module";
import { RegistrationsController } from "./registrations.controller";
import { RegistrationsService } from "./registrations.service";

@Module({
  imports: [BillingModule, ModulesModule],
  controllers: [RegistrationsController],
  providers: [RegistrationsService],
  exports: [RegistrationsService],
})
export class RegistrationsModule {}
