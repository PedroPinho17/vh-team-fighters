import { Module } from "@nestjs/common";
import { BillingModule } from "../billing/billing.module";
import { MediaModule } from "../media/media.module";
import { RedisModule } from "../redis/redis.module";
import { MembersController } from "./members.controller";
import { MembersImportController } from "./members-import.controller";
import { MembersImportService } from "./members-import.service";
import { MembersService } from "./members.service";

@Module({
  imports: [BillingModule, MediaModule, RedisModule],
  controllers: [MembersController, MembersImportController],
  providers: [MembersService, MembersImportService],
  exports: [MembersService],
})
export class MembersModule {}
