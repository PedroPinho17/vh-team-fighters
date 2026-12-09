import { Body, Controller, Get, Inject, Param, Patch, UseGuards } from "@nestjs/common";
import { UserRole } from "@vh/database";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { RequirePermission, RequireBackoffice } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import { UpdateModuleFlagDto } from "./modules.dto";
import { ModulesService } from "./modules.service";

@Controller()
export class ModulesController {
  constructor(@Inject(ModulesService) private readonly modules: ModulesService) {}

  @Get("api/public/modules")
  listPublic() {
    return this.modules.listPublicEnabledMap();
  }

  @Get("api/admin/modules")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("sistema.modulos")
  listAdmin() {
    return this.modules.listAdmin();
  }

  @Patch("api/admin/modules/:key")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("sistema.modulos")
  update(
    @Param("key") key: string,
    @Body() dto: UpdateModuleFlagDto,
    @CurrentUser() user: SessionUser,
  ) {
    return this.modules.setEnabled(key, dto.enabled, user.id);
  }
}
