import { Body, Controller, Delete, Get, Param, Post, Put, UseGuards } from "@nestjs/common";
import { GalleryAlbumsService } from "./gallery-albums.service";
import { CreateGalleryAlbumDto, UpdateGalleryAlbumDto } from "./gallery-albums.dto";
import { RequirePermission } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import { AdminGuard } from "../auth/auth.guard";
import { RequireModule } from "../modules/module.decorator";
import { ModuleFlagGuard } from "../modules/module-flag.guard";

@Controller("api/admin/gallery-albums")
@UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
@RequirePermission("site.gallery")
@RequireModule("gallery")
export class GalleryAlbumsController {
  constructor(private readonly albums: GalleryAlbumsService) {}

  @Get()
  list() {
    return this.albums.listAdmin();
  }

  @Get(":id/photos")
  photos(@Param("id") id: string) {
    return this.albums.photos(id);
  }

  @Post()
  create(@Body() dto: CreateGalleryAlbumDto) {
    return this.albums.create(dto);
  }

  @Put(":id")
  update(@Param("id") id: string, @Body() dto: UpdateGalleryAlbumDto) {
    return this.albums.update(id, dto);
  }

  @Delete(":id")
  remove(@Param("id") id: string) {
    return this.albums.remove(id);
  }
}
