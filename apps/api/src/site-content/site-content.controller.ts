import { Body, Controller, Get, Inject, Param, Put, UseGuards } from "@nestjs/common";
import { UserRole } from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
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
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  getSettings() {
    return this.siteContent.getSettingsAdmin();
  }

  @Put("api/admin/site-settings")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  updateSettings(@Body() dto: UpdateSiteSettingsDto) {
    return this.siteContent.updateSettings(dto);
  }

  @Get("api/admin/pages")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  listPages() {
    return this.siteContent.listPagesAdmin();
  }

  @Get("api/admin/pages/:key")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  getPage(@Param("key") key: string) {
    return this.siteContent.getPageAdmin(key);
  }

  @Put("api/admin/pages/:key")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  upsertPage(@Param("key") key: string, @Body() dto: UpdatePageContentDto) {
    return this.siteContent.upsertPage(key, dto);
  }
}
