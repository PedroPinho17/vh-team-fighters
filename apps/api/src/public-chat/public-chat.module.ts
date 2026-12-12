import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import {
  AssociationPost,
  ContactSettings,
  FaqItem,
  Modality,
  PageContent,
  Plan,
  SiteSettings,
  Sponsor,
  TrainingSlot,
} from "@vh/database";
import { AssistantSqlModule } from "../assistant-sql/assistant-sql.module";
import { PublicChatController } from "./public-chat.controller";
import { PublicChatContextService } from "./public-chat.context";
import { PublicChatService } from "./public-chat.service";

/**
 * Strictly isolated public chat. Imports ONLY public content entities + shared
 * Modules/Redis/LLM, plus AssistantSqlModule, used here only with the public scope
 * (views in `assistant_public`, role `vh_assistant_public`, no personal data).
 * NEVER imports Members, Charges, Payments, Enrollments or the AdminAssistant module.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      SiteSettings,
      ContactSettings,
      PageContent,
      Modality,
      TrainingSlot,
      Plan,
      FaqItem,
      AssociationPost,
      Sponsor,
    ]),
    AssistantSqlModule,
  ],
  controllers: [PublicChatController],
  providers: [PublicChatContextService, PublicChatService],
})
export class PublicChatModule {}
