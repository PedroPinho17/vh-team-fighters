import {
  Body,
  Controller,
  HttpException,
  HttpStatus,
  Inject,
  OnModuleInit,
  Post,
  UseGuards,
} from "@nestjs/common";
import { UserRole } from "@vh/database";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { RequirePermission, RequireBackoffice } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import { RedisRateLimiter } from "../common/rate-limit";
import { RedisService } from "../redis/redis.service";
import { AdminTranslateDto } from "./translate.dto";
import { TranslateService } from "./translate.service";

export const ADMIN_TRANSLATE_LIMIT = 20;
export const ADMIN_TRANSLATE_WINDOW_MS = 10 * 60 * 1000;
export const ADMIN_TRANSLATE_RATE_LIMITED =
  "Demasiados pedidos de tradução. Espera alguns minutos e tenta novamente.";

@Controller()
export class TranslateController implements OnModuleInit {
  private limiter!: RedisRateLimiter;

  constructor(
    @Inject(TranslateService) private readonly translate: TranslateService,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {}

  onModuleInit() {
    // Protects the DeepL quota: 20 previews / 10 min per admin user (memory fallback).
    this.limiter = new RedisRateLimiter(
      this.redis.client,
      ADMIN_TRANSLATE_LIMIT,
      ADMIN_TRANSLATE_WINDOW_MS,
      "rl:admin-translate",
    );
  }

  @Post("api/admin/translate")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("sistema.traducoes")
  async preview(@Body() dto: AdminTranslateDto, @CurrentUser() user: SessionUser) {
    if (!(await this.limiter.allow(user.id))) {
      throw new HttpException(ADMIN_TRANSLATE_RATE_LIMITED, HttpStatus.TOO_MANY_REQUESTS);
    }
    const texts = await this.translate.translateForAdmin(dto.texts, dto.targetLocale);
    return { texts };
  }
}
