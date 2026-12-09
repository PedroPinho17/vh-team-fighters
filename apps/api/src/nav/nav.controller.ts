import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from "@nestjs/common";
import { UserRole } from "@vh/database";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { RequirePermission, RequireBackoffice } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import { CreateNavItemDto, ReorderNavDto, UpdateNavItemDto } from "./nav.dto";
import { NavService } from "./nav.service";

@Controller()
export class NavController {
  constructor(@Inject(NavService) private readonly nav: NavService) {}

  /** Visible menu tree for the public header. `?lang=` is applied by PublicLocaleInterceptor. */
  @Get("api/public/nav")
  listPublic() {
    return this.nav.listPublic();
  }

  @Get("api/admin/nav")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("sistema.menu")
  listAdmin() {
    return this.nav.listAdmin();
  }

  @Get("api/admin/nav/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("sistema.menu")
  getAdmin(@Param("id") id: string) {
    return this.nav.getAdmin(id);
  }

  @Post("api/admin/nav")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("sistema.menu")
  create(@Body() dto: CreateNavItemDto, @CurrentUser() user: SessionUser) {
    return this.nav.create(dto, { id: user.id, role: user.role });
  }

  @Put("api/admin/nav/reorder")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("sistema.menu")
  reorder(@Body() dto: ReorderNavDto, @CurrentUser() user: SessionUser) {
    return this.nav.reorder(dto, { id: user.id, role: user.role });
  }

  @Patch("api/admin/nav/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("sistema.menu")
  update(
    @Param("id") id: string,
    @Body() dto: UpdateNavItemDto,
    @CurrentUser() user: SessionUser,
  ) {
    return this.nav.update(id, dto, { id: user.id, role: user.role });
  }

  @Delete("api/admin/nav/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("sistema.menu")
  remove(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    return this.nav.remove(id, { id: user.id, role: user.role });
  }
}
