import { Module } from "@nestjs/common";
import { BillingModule } from "../billing/billing.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { RedisModule } from "../redis/redis.module";
import {
  GraduationsAdminController,
  GraduationsPublicController,
} from "./graduations.controller";
import { GraduationsService } from "./graduations.service";

@Module({
  imports: [BillingModule, NotificationsModule, RedisModule],
  controllers: [GraduationsAdminController, GraduationsPublicController],
  providers: [GraduationsService],
  exports: [GraduationsService],
})
export class GraduationsModule {}
