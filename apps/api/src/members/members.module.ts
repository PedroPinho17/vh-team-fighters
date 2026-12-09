import { Module } from "@nestjs/common";
import { BillingModule } from "../billing/billing.module";
import { MediaModule } from "../media/media.module";
import { MembersController } from "./members.controller";
import { MembersService } from "./members.service";

@Module({
  imports: [BillingModule, MediaModule],
  controllers: [MembersController],
  providers: [MembersService],
  exports: [MembersService],
})
export class MembersModule {}
