import { Body, Controller, Get, Inject, Param, Put, UseGuards } from "@nestjs/common";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { RequirePermission } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import { UpdatePageContentDto, UpdateSiteSettingsDto } from "./site-content.dto";
import { SiteContentService } from "./site-content.service";

@Controller()
export class SiteContentController {
  constructor(@Inject(SiteContentService) private readonly siteContent: SiteContentService) {}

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
