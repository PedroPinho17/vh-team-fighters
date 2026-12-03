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
import { PublicChatController } from "./public-chat.controller";
import { PublicChatContextService } from "./public-chat.context";
import { PublicChatService } from "./public-chat.service";

/**
 * Strictly isolated public chat. Imports ONLY public content entities + shared
 * Modules/Redis/LLM. NEVER imports Members, Charges, Payments, Enrollments,
 * AuditLog, or AdminAssistant modules.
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
  ],
  controllers: [PublicChatController],
  providers: [PublicChatContextService, PublicChatService],
})
export class PublicChatModule {}
