import {
  type ArgumentsHost,
  Body,
  Catch,
  Controller,
  type ExceptionFilter,
  PayloadTooLargeException,
  UseFilters,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Express, Response } from "express";
import { IsIn, IsOptional, IsString, MaxLength } from "class-validator";
import { ASSISTANT_DOCUMENT_VISIBILITIES } from "@vh/database";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermission } from "../auth/require-permission.decorator";
import { RequireModule } from "../modules/module.decorator";
import { ModuleFlagGuard } from "../modules/module-flag.guard";
import { ASSISTANT_DOC_MAX_BYTES, ASSISTANT_DOC_NAME_MAX, DOC_TOO_LARGE } from "./assistant-documents.constants";
import { AssistantDocumentsService } from "./assistant-documents.service";

export class UpdateAssistantDocumentDto {
  @IsOptional()
  @IsString()
  @MaxLength(ASSISTANT_DOC_NAME_MAX)
  name?: string;

  @IsOptional()
  @IsIn(ASSISTANT_DOCUMENT_VISIBILITIES)
  visibility?: string;
}

/** Multer keeps the file in memory and stops at the limit. */
const UPLOAD = FileInterceptor("file", { limits: { fileSize: ASSISTANT_DOC_MAX_BYTES, files: 1 } });

/** Multer's «File too large» in pt-PT. */
@Catch(PayloadTooLargeException)
export class PdfTooLargeFilter implements ExceptionFilter {
  catch(_error: PayloadTooLargeException, host: ArgumentsHost) {
    host.switchToHttp().getResponse<Response>().status(413).json({ statusCode: 413, message: DOC_TOO_LARGE });
  }
}

export function sendPdf(res: Response, file: { buffer: Buffer; fileName: string }, cache: string) {
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(file.fileName)}`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", cache);
  return new StreamableFile(file.buffer);
}

/**
 * «Documentos do assistente». Same area as the assistant (SUPER_ADMIN, ADMIN and PRESIDENT;
 * never «Membro»/EDITOR).
 */
@Controller("api/admin/assistant/documents")
@UseGuards(AdminGuard, PermissionGuard)
@RequirePermission("clube.assistente")
@UseFilters(PdfTooLargeFilter)
export class AssistantDocumentsController {
  constructor(@Inject(AssistantDocumentsService) private readonly documents: AssistantDocumentsService) {}

  @Get()
  list() {
    return this.documents.list();
  }

  @Post()
  @UseInterceptors(UPLOAD)
  create(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: { name?: string; visibility?: string },
    @CurrentUser() user: SessionUser,
  ) {
    return this.documents.create(file, { name: body?.name, visibility: body?.visibility }, this.actor(user));
  }

  @Patch(":id")
  update(@Param("id") id: string, @Body() dto: UpdateAssistantDocumentDto, @CurrentUser() user: SessionUser) {
    return this.documents.update(id, dto, this.actor(user));
  }

  @Put(":id/file")
  @UseInterceptors(UPLOAD)
  replace(
    @Param("id") id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: SessionUser,
  ) {
    return this.documents.replace(id, file, this.actor(user));
  }

  @Delete(":id")
  remove(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    return this.documents.remove(id, this.actor(user));
  }

  @Get(":id/file")
  async file(@Param("id") id: string, @Res({ passthrough: true }) res: Response) {
    return sendPdf(res, await this.documents.file(id, "internal"), "private, no-store");
  }

  private actor(user: SessionUser) {
    return { id: user.id, role: user.role ?? "NONE" };
  }
}

/** Public PDFs cited by the public chat. Internal documents do not exist here. */
@Controller("api/public/assistant-documents")
@UseGuards(ModuleFlagGuard)
@RequireModule("public_chat")
export class PublicAssistantDocumentsController {
  constructor(@Inject(AssistantDocumentsService) private readonly documents: AssistantDocumentsService) {}

  @Get(":id/file")
  async file(@Param("id") id: string, @Res({ passthrough: true }) res: Response) {
    return sendPdf(res, await this.documents.file(id, "public"), "public, max-age=300");
  }
}
