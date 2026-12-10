import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { RequirePermission } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import { CreateCustomPageDto, UpdateCustomPageDto } from "./custom-pages.dto";
import { CustomPagesService } from "./custom-pages.service";

@Controller()
export class CustomPagesController {
  constructor(@Inject(CustomPagesService) private readonly pages: CustomPagesService) {}

  @Get("api/public/custom-pages")
  listPublished() {
    return this.pages.listPublishedPublic();
  }

  @Get("api/public/custom-pages/:slug")
  getPublished(@Param("slug") slug: string) {
    return this.pages.getPublishedBySlug(slug);
  }

  @Get("api/admin/custom-pages")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.paginas")
  listAdmin() {
    return this.pages.listAdmin();
  }

  @Get("api/admin/custom-pages/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.paginas")
  getAdmin(@Param("id") id: string) {
    return this.pages.getAdmin(id);
  }

  @Post("api/admin/custom-pages")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.paginas")
  create(@Body() dto: CreateCustomPageDto, @CurrentUser() user: SessionUser) {
    return this.pages.create(dto, user);
  }

  @Patch("api/admin/custom-pages/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.paginas")
  update(
    @Param("id") id: string,
    @Body() dto: UpdateCustomPageDto,
    @CurrentUser() user: SessionUser,
  ) {
    return this.pages.update(id, dto, user);
  }

  @Delete("api/admin/custom-pages/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.paginas")
  remove(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    return this.pages.remove(id, user);
  }
}
