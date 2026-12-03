import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { Charge, Enrollment, Member, Payment, Plan } from "@vh/database";
import { BillingModule } from "../billing/billing.module";
import { LlmModule } from "../llm/llm.module";
import { ModulesModule } from "../modules/modules.module";
import { RedisModule } from "../redis/redis.module";
import { AdminAssistantController } from "./admin-assistant.controller";
import { AdminAssistantService } from "./admin-assistant.service";
import { AssistantToolsService } from "./assistant-tools.service";

@Module({
  imports: [
    TypeOrmModule.forFeature([Charge, Member, Payment, Plan, Enrollment]),
    BillingModule,
    ModulesModule,
    RedisModule,
    LlmModule,
  ],
  controllers: [AdminAssistantController],
  providers: [AdminAssistantService, AssistantToolsService],
})
export class AdminAssistantModule {}
