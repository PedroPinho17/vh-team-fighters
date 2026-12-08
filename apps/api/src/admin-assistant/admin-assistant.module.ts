import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import {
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
import { AdminAssistantService } from "./admin-assistant.service";
import { AssistantToolsService } from "./assistant-tools.service";

@Module({
  imports: [
    TypeOrmModule.forFeature([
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
  controllers: [AdminAssistantController],
  providers: [AdminAssistantService, AssistantToolsService],
})
export class AdminAssistantModule {}
