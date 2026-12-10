import {
  Body,
  Controller,
  Delete,
  Get,
  HttpException,
  HttpStatus,
  Inject,
  Logger,
  OnModuleInit,
  Post,
  Put,
  Query,
  UseGuards,
} from "@nestjs/common";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { RequirePermission } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import { type AuditInput, AuditService } from "../billing/audit.service";
import { RedisRateLimiter } from "../common/rate-limit";
import { RedisService } from "../redis/redis.service";
import {
  DeleteTranslationQueryDto,
  GenerateMissingTranslationsDto,
  GenerateTranslationsDto,
  GetTranslationsQueryDto,
  TranslationSummaryQueryDto,
  TranslationsOverviewQueryDto,
  UpsertTranslationDto,
} from "./content-translations.dto";
import { ContentTranslationsService } from "./content-translations.service";
import { DEEPL_NOT_CONFIGURED } from "../translate/translate.service";

type MutationOutcome = {
  deleted: number;
  tags: string[];
  regenerated?: boolean;
  message?: string;
};

export const GENERATE_LIMIT = 30;
export const GENERATE_WINDOW_MS = 10 * 60 * 1000;
export const GENERATE_RATE_LIMITED =
  "Demasiados pedidos ao DeepL. Espera alguns minutos e tenta novamente.";

export const BULK_GENERATE_LIMIT = 10;
export const BULK_GENERATE_WINDOW_MS = 10 * 60 * 1000;
export const BULK_GENERATE_RATE_LIMITED =
  "Demasiados pedidos de tradução em lote. Espera alguns minutos e tenta novamente.";

@Controller("api/admin/translations")
@UseGuards(AdminGuard, PermissionGuard)
@RequirePermission("sistema.traducoes")
export class ContentTranslationsController implements OnModuleInit {
  private readonly logger = new Logger(ContentTranslationsController.name);
  private limiter!: RedisRateLimiter;
  private bulkLimiter!: RedisRateLimiter;

  constructor(
    @Inject(ContentTranslationsService) private readonly translations: ContentTranslationsService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {}

  onModuleInit() {
    // Protects the DeepL quota: 30 generations / 10 min per admin user.
    this.limiter = new RedisRateLimiter(
      this.redis.client,
      GENERATE_LIMIT,
      GENERATE_WINDOW_MS,
      "rl:admin-content-translate",
    );
    this.bulkLimiter = new RedisRateLimiter(
      this.redis.client,
      BULK_GENERATE_LIMIT,
      BULK_GENERATE_WINDOW_MS,
      "rl:admin-content-translate-bulk",
    );
  }

  @Get()
  list(@Query() query: GetTranslationsQueryDto) {
    return this.translations.listByEntity(query.entityType, query.entityId);
  }

  @Get("overview")
  overview(@Query() query: TranslationsOverviewQueryDto) {
    return this.translations.listStaleMissing({
      area: query.area,
      locale: query.locale,
      status: query.status,
      limit: query.limit,
      offset: query.offset,
    });
  }

  @Get("summary")
  summary(@Query() query: TranslationSummaryQueryDto) {
    return this.translations.summarizeEntityType(query.entityType);
  }

  @Get("deepl-status")
  deeplStatus() {
    return { configured: this.translations.isDeeplConfigured() };
  }

  @Put()
  async upsert(@Body() dto: UpsertTranslationDto, @CurrentUser() user: SessionUser) {
    const result = await this.translations.upsertManual(dto, user.id);
    await this.record(user, {
      action: "content_translation.update",
      entityType: dto.entityType,
      entityId: dto.entityId,
      metadata: { field: dto.field, locale: dto.locale, source: "manual" },
    });
    return result;
  }

  @Delete()
  async remove(@Query() query: DeleteTranslationQueryDto, @CurrentUser() user: SessionUser) {
    let result: MutationOutcome;
    if (!query.regenerate) {
      result = await this.translations.deleteOverride(query);
    } else if (await this.limiter.allow(user.id)) {
      // One request: delete the manual text and ask DeepL again (never fails the removal).
      result = await this.translations.resetToAutomatic(query, user.id);
    } else {
      result = {
        ...(await this.translations.deleteOverride(query)),
        regenerated: false,
        message: GENERATE_RATE_LIMITED,
      };
    }
    await this.record(user, {
      action: "content_translation.delete",
      entityType: query.entityType,
      entityId: query.entityId,
      metadata: {
        field: query.field,
        locale: query.locale,
        deleted: result.deleted,
        ...("regenerated" in result ? { regenerated: result.regenerated } : {}),
      },
    });
    return result;
  }

  @Post("generate")
  async generate(@Body() dto: GenerateTranslationsDto, @CurrentUser() user: SessionUser) {
    if (!(await this.limiter.allow(user.id))) {
      throw new HttpException(GENERATE_RATE_LIMITED, HttpStatus.TOO_MANY_REQUESTS);
    }
    const result = await this.translations.generate(dto, user.id);
    await this.record(user, {
      action: "content_translation.generate",
      entityType: dto.entityType,
      entityId: dto.entityId,
      metadata: {
        field: dto.field ?? null,
        locale: dto.locale ?? null,
        generated: result.generated,
        skipped: result.skipped,
        overwriteManual: dto.overwriteManual === true,
      },
    });
    return result;
  }

  @Post("generate-missing")
  async generateMissing(
    @Body() dto: GenerateMissingTranslationsDto,
    @CurrentUser() user: SessionUser,
  ) {
    if (!(await this.bulkLimiter.allow(user.id))) {
      throw new HttpException(BULK_GENERATE_RATE_LIMITED, HttpStatus.TOO_MANY_REQUESTS);
    }
    if (!this.translations.isDeeplConfigured()) {
      throw new HttpException(DEEPL_NOT_CONFIGURED, HttpStatus.SERVICE_UNAVAILABLE);
    }
    const result = await this.translations.generateMissing(dto, user.id);
    await this.record(user, {
      action: "content_translation.bulk_generate",
      entityType: dto.entityType ?? dto.area ?? "all",
      entityId: null,
      metadata: {
        area: dto.area ?? null,
        entityType: dto.entityType ?? null,
        locale: dto.locale ?? null,
        limit: dto.limit ?? null,
        processedEntities: result.processedEntities,
        translatedFields: result.translatedFields,
        skippedManual: result.skippedManual,
        failedCount: result.failedEntities.length,
        remainingEntities: result.remainingEntities,
      },
    });
    return result;
  }

  /** The translation is already saved: an audit failure is logged, never shown as a failed save. */
  private async record(user: SessionUser, input: Omit<AuditInput, "actorUserId" | "actorRole">) {
    try {
      await this.audit.record({
        ...input,
        entityId: input.entityId?.slice(0, 64) ?? null,
        actorUserId: user.id,
        actorRole: user.role,
      });
    } catch (error) {
      this.logger.warn(
        `Auditoria de tradução não gravada (${error instanceof Error ? error.name : "erro"}).`,
      );
    }
  }
}
