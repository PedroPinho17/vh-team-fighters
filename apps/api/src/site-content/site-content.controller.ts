import {
  Body,
  Controller,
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
import { RequirePermission } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import { RedisRateLimiter } from "../common/rate-limit";
import { RedisService } from "../redis/redis.service";
import { GeocodingService } from "./geocoding.service";
import {
  GeocodeAddressDto,
  UpdatePageContentDto,
  UpdateSiteSettingsDto,
} from "./site-content.dto";
import { SiteContentService } from "./site-content.service";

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
  getSettings() {
    return this.siteContent.getSettingsAdmin();
  }

  @Put("api/admin/site-settings")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.paginas")
  updateSettings(@Body() dto: UpdateSiteSettingsDto, @CurrentUser() user: SessionUser) {
    return this.siteContent.updateSettings(dto, user.role);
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
