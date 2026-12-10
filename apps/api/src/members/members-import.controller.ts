import {
  Controller,
  Get,
  HttpException,
  HttpStatus,
  Inject,
  OnModuleInit,
  Post,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  Body,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Response } from "express";
import type { Express } from "express";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { RequirePermission } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import { RedisRateLimiter } from "../common/rate-limit";
import { RedisService } from "../redis/redis.service";
import {
  IMPORT_MAX_BYTES,
  IMPORT_PREVIEW_RATE_LIMIT,
  IMPORT_PREVIEW_RATE_WINDOW_MS,
  IMPORT_RATE_LIMIT,
  IMPORT_RATE_LIMITED,
  IMPORT_RATE_WINDOW_MS,
} from "./members-import.constants";
import { MembersImportService } from "./members-import.service";

@Controller("api/admin/members/import")
@UseGuards(AdminGuard, PermissionGuard)
@RequirePermission("clube.atletas")
export class MembersImportController implements OnModuleInit {
  private commitLimiter!: RedisRateLimiter;
  private previewLimiter!: RedisRateLimiter;

  constructor(
    @Inject(MembersImportService) private readonly imports: MembersImportService,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {}

  onModuleInit() {
    this.commitLimiter = new RedisRateLimiter(
      this.redis.client,
      IMPORT_RATE_LIMIT,
      IMPORT_RATE_WINDOW_MS,
      "rl:admin-members-import",
    );
    this.previewLimiter = new RedisRateLimiter(
      this.redis.client,
      IMPORT_PREVIEW_RATE_LIMIT,
      IMPORT_PREVIEW_RATE_WINDOW_MS,
      "rl:admin-members-import-preview",
    );
  }

  @Get("template")
  async template(@Res({ passthrough: true }) res: Response) {
    const file = await this.imports.buildTemplate();
    res.setHeader("Content-Type", file.contentType);
    res.setHeader("Content-Disposition", `attachment; filename="${file.filename}"`);
    res.setHeader("Cache-Control", "no-store");
    return new StreamableFile(file.buffer);
  }

  @Post("preview")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: IMPORT_MAX_BYTES } }))
  async preview(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body("options") optionsRaw: string | undefined,
    @CurrentUser() user: SessionUser,
  ) {
    if (!(await this.previewLimiter.allow(user.id))) {
      throw new HttpException(IMPORT_RATE_LIMITED, HttpStatus.TOO_MANY_REQUESTS);
    }
    const upload = this.requireFile(file);
    const options = this.imports.parseOptionsJson(optionsRaw);
    try {
      return await this.imports.preview(upload, options);
    } catch (error) {
      this.rethrowParseError(error);
    }
  }

  @Post("commit")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: IMPORT_MAX_BYTES } }))
  async commit(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body("options") optionsRaw: string | undefined,
    @CurrentUser() user: SessionUser,
  ) {
    if (!(await this.commitLimiter.allow(user.id))) {
      throw new HttpException(IMPORT_RATE_LIMITED, HttpStatus.TOO_MANY_REQUESTS);
    }
    const upload = this.requireFile(file);
    const options = this.imports.parseOptionsJson(optionsRaw);
    try {
      return await this.imports.commit(upload, options, {
        id: user.id,
        role: user.role ?? "NONE",
      });
    } catch (error) {
      this.rethrowParseError(error);
    }
  }

  private requireFile(file: Express.Multer.File | undefined): {
    buffer: Buffer;
    originalname: string;
  } {
    if (!file?.buffer?.byteLength) {
      throw new HttpException("Escolhe um ficheiro Excel (.xlsx) ou CSV (.csv).", HttpStatus.BAD_REQUEST);
    }
    return { buffer: file.buffer, originalname: file.originalname || "import.xlsx" };
  }

  private rethrowParseError(error: unknown): never {
    if (error instanceof HttpException) throw error;
    if (error && typeof error === "object" && "status" in error && (error as { status: number }).status === 400) {
      throw new HttpException(
        error instanceof Error ? error.message : "Ficheiro inválido.",
        HttpStatus.BAD_REQUEST,
      );
    }
    throw error;
  }
}
