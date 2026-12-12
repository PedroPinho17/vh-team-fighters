import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AssistantDocument, AssistantDocumentPage, AuditLog } from "@vh/database";
import { AuditService } from "../billing/audit.service";
import { MediaModule } from "../media/media.module";
import {
  AssistantDocumentsController,
  PublicAssistantDocumentsController,
} from "./assistant-documents.controller";
import { AssistantDocumentsService } from "./assistant-documents.service";

/**
 * «Documentos do assistente»: PDFs with their text per page, searched by both assistants
 * (the public chat only sees `PUBLIC` documents). Shared by AdminAssistantModule and
 * PublicChatModule.
 */
@Module({
  imports: [TypeOrmModule.forFeature([AssistantDocument, AssistantDocumentPage, AuditLog]), MediaModule],
  controllers: [AssistantDocumentsController, PublicAssistantDocumentsController],
  providers: [AssistantDocumentsService, AuditService],
  exports: [AssistantDocumentsService],
})
export class AssistantDocumentsModule {}
