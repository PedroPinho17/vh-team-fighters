import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Inject,
  OnModuleInit,
  Param,
  Post,
  Put,
  UseGuards,
} from "@nestjs/common";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { RequireBackoffice, RequirePermission } from "../auth/require-permission.decorator";
import { can } from "@vh/shared";
import { PermissionGuard } from "../auth/permission.guard";
import { RedisRateLimiter } from "../common/rate-limit";
import { RedisService } from "../redis/redis.service";
import { GeocodingService } from "./geocoding.service";
import {
  GeocodeAddressDto,
  SITE_LIMIT_PERMISSIONS,
  UpdatePageContentDto,
  UpdateSiteLimitsDto,
  UpdateSiteSettingsDto,
} from "./site-content.dto";
import { SiteContentService } from "./site-content.service";

export const SITE_LIMITS_FORBIDDEN = "Sem permissão para alterar este limite.";

/** Each sent limit needs the permission of the area that shows it (Horários, Página inicial…). */
export function assertSiteLimitPermissions(dto: UpdateSiteLimitsDto, role: string | null | undefined) {
  for (const [field, area] of Object.entries(SITE_LIMIT_PERMISSIONS)) {
    if ((dto as Record<string, unknown>)[field] === undefined) continue;
    if (!role || !can(role, area)) throw new ForbiddenException(SITE_LIMITS_FORBIDDEN);
  }
}

/** Nominatim usage policy: keep admin geocode calls modest. */
export const ADMIN_GEOCODE_LIMIT = 20;
export const ADMIN_GEOCODE_WINDOW_MS = 10 * 60 * 1000;
export const ADMIN_GEOCODE_RATE_LIMITED =
  "Demasiados pedidos de geocodificação. Espera alguns minutos e tenta novamente.";

@Controller()
export class SiteContentController implements OnModuleInit {
  private geocodeLimiter!: RedisRateLimiter;

  constructor(
    @Inject(SiteContentService) private readonly siteContent: SiteContentService,
    @Inject(GeocodingService) private readonly geocoding: GeocodingService,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {}

  onModuleInit() {
    this.geocodeLimiter = new RedisRateLimiter(
      this.redis.client,
      ADMIN_GEOCODE_LIMIT,
      ADMIN_GEOCODE_WINDOW_MS,
      "rl:admin-geocode",
    );
  }

  @Get("api/public/site-content")
  getPublic() {
    return this.siteContent.getPublicBundle();
  }

  @Get("api/admin/site-settings")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.paginas")
  getSettings(@CurrentUser() user: SessionUser) {
    return this.siteContent.getSettingsAdmin(user.role);
  }

  @Put("api/admin/site-settings")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.paginas")
  updateSettings(@Body() dto: UpdateSiteSettingsDto, @CurrentUser() user: SessionUser) {
    return this.siteContent.updateSettings(dto, user.role, user.id);
  }

  /** Display limits (no private fields), for the Horários / Página inicial / Patrocinadores pages. */
  @Get("api/admin/site-limits")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequireBackoffice()
  getLimits() {
    return this.siteContent.getLimitsAdmin();
  }

  @Put("api/admin/site-limits")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequireBackoffice()
  updateLimits(@Body() dto: UpdateSiteLimitsDto, @CurrentUser() user: SessionUser) {
    assertSiteLimitPermissions(dto, user.role);
    return this.siteContent.updateLimits(dto, user.role, user.id);
  }

  /**
   * Admin-only geocode via Nominatim. Never called from public pages.
   * Rate-limited per admin (project equivalent of @Throttle).
   */
  @Post("api/admin/geocode")
  @HttpCode(HttpStatus.OK)
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.paginas")
  async geocode(@Body() dto: GeocodeAddressDto, @CurrentUser() user: SessionUser) {
    if (!(await this.geocodeLimiter.allow(user.id))) {
      throw new HttpException(ADMIN_GEOCODE_RATE_LIMITED, HttpStatus.TOO_MANY_REQUESTS);
    }
    return this.geocoding.geocodeAddress(dto.address);
  }

  @Get("api/admin/pages")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.paginas")
  listPages() {
    return this.siteContent.listPagesAdmin();
  }

  @Get("api/admin/pages/:key")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.paginas")
  getPage(@Param("key") key: string) {
    return this.siteContent.getPageAdmin(key);
  }

  @Put("api/admin/pages/:key")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.paginas")
  upsertPage(@Param("key") key: string, @Body() dto: UpdatePageContentDto) {
    return this.siteContent.upsertPage(key, dto);
  }
}
