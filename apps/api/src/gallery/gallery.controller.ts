import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  UseGuards,
} from "@nestjs/common";
import { GalleryService } from "./gallery.service";
import { UpsertGalleryDto } from "./gallery.dto";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { UserRole } from "@vh/database";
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
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("gallery")
  listAdmin() {
    return this.galleryService.listAdmin();
  }

  @Get("api/admin/gallery/:id")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("gallery")
  getAdmin(@Param("id") id: string) {
    return this.galleryService.getAdmin(id);
  }

  @Post("api/admin/gallery")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("gallery")
  create(@Body() dto: UpsertGalleryDto) {
    return this.galleryService.create(dto);
  }

  @Put("api/admin/gallery/:id")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("gallery")
  update(@Param("id") id: string, @Body() dto: UpsertGalleryDto) {
    return this.galleryService.update(id, dto);
  }

  @Delete("api/admin/gallery/:id")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("gallery")
  remove(@Param("id") id: string) {
    return this.galleryService.remove(id);
  }
}
