import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import {
  AssistantSqlScopeView,
  Charge,
  Enrollment,
  Event,
  FaqItem,
  GalleryItem,
  Member,
  MemberModality,
  Modality,
  Notification,
  Payment,
  Plan,
  Post,
  Sponsor,
  TrainingSlot,
} from "@vh/database";
import { BillingModule } from "../billing/billing.module";
import { LlmModule } from "../llm/llm.module";
import { ModulesModule } from "../modules/modules.module";
import { RedisModule } from "../redis/redis.module";
import { RegistrationsModule } from "../registrations/registrations.module";
import { AdminAssistantController } from "./admin-assistant.controller";
import { AssistantAccessController } from "./assistant-access.controller";
import { AdminAssistantService } from "./admin-assistant.service";
import { AssistantToolsService } from "./assistant-tools.service";
import { AssistantSqlService } from "./sql/assistant-sql.service";
import { AssistantSqlAllowlistService } from "./sql/sql-allowlist.service";
import { AssistantSqlExecutor } from "./sql/sql-executor";

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AssistantSqlScopeView,
      Charge,
      Member,
      MemberModality,
      Modality,
      Notification,
      Payment,
      Plan,
      Enrollment,
      Event,
      Post,
      GalleryItem,
      FaqItem,
      TrainingSlot,
      Sponsor,
    ]),
    BillingModule,
    ModulesModule,
    RedisModule,
    LlmModule,
    RegistrationsModule,
  ],
  controllers: [AdminAssistantController, AssistantAccessController],
  providers: [
    AdminAssistantService,
    AssistantToolsService,
    AssistantSqlService,
    AssistantSqlExecutor,
    AssistantSqlAllowlistService,
  ],
  exports: [AssistantSqlService],
})
export class AdminAssistantModule {}
