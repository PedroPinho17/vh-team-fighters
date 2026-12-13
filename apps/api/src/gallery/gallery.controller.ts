import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from "@nestjs/common";
import { GalleryService } from "./gallery.service";
import { UpsertGalleryDto } from "./gallery.dto";
import { RequirePermission } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import { AdminGuard } from "../auth/auth.guard";
import { RequireModule } from "../modules/module.decorator";
import { ModuleFlagGuard } from "../modules/module-flag.guard";

@Controller()
export class GalleryController {
  constructor(private readonly galleryService: GalleryService) {}

  @Get("api/public/gallery")
  @UseGuards(ModuleFlagGuard)
  @RequireModule("gallery")
  listPublic() {
    return this.galleryService.listPublic();
  }

  @Get("api/admin/gallery")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.gallery")
  @RequireModule("gallery")
  listAdmin(@Query("page") page?: string, @Query("limit") limit?: string) {
    return this.galleryService.listAdmin(page, limit);
  }

  @Get("api/admin/gallery/:id")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.gallery")
  @RequireModule("gallery")
  getAdmin(@Param("id") id: string) {
    return this.galleryService.getAdmin(id);
  }

  @Post("api/admin/gallery")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.gallery")
  @RequireModule("gallery")
  create(@Body() dto: UpsertGalleryDto) {
    return this.galleryService.create(dto);
  }

  @Put("api/admin/gallery/:id")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.gallery")
  @RequireModule("gallery")
  update(@Param("id") id: string, @Body() dto: UpsertGalleryDto) {
    return this.galleryService.update(id, dto);
  }

  @Delete("api/admin/gallery/:id")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.gallery")
  @RequireModule("gallery")
  remove(@Param("id") id: string) {
    return this.galleryService.remove(id);
  }
}
