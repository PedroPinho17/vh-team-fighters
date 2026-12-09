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
import { UserRole } from "@vh/database";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { RequirePermission, RequireBackoffice } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import { type AuditInput, AuditService } from "../billing/audit.service";
import { RedisRateLimiter } from "../common/rate-limit";
import { RedisService } from "../redis/redis.service";
import {
  DeleteTranslationQueryDto,
  GenerateTranslationsDto,
  GetTranslationsQueryDto,
  TranslationsOverviewQueryDto,
  UpsertTranslationDto,
} from "./content-translations.dto";
import { ContentTranslationsService } from "./content-translations.service";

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

@Controller("api/admin/translations")
@UseGuards(AdminGuard, PermissionGuard)
@RequirePermission("sistema.traducoes")
export class ContentTranslationsController implements OnModuleInit {
  private readonly logger = new Logger(ContentTranslationsController.name);
  private limiter!: RedisRateLimiter;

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
