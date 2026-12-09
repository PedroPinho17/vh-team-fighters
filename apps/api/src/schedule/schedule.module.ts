import { Module } from "@nestjs/common";
import { BillingModule } from "../billing/billing.module";
import { RedisModule } from "../redis/redis.module";
import { ScheduleController } from "./schedule.controller";
import { ScheduleExceptionController } from "./schedule-exception.controller";
import { ScheduleExceptionService } from "./schedule-exception.service";
import { ScheduleService } from "./schedule.service";

@Module({
  imports: [BillingModule, RedisModule],
  controllers: [ScheduleController, ScheduleExceptionController],
  providers: [ScheduleService, ScheduleExceptionService],
})
export class ScheduleModule {}
