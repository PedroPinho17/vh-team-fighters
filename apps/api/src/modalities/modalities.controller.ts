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
import { AdminGuard } from "../auth/auth.guard";
import { RequirePermission, RequireBackoffice } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import { SetHomeFeaturedDto, UpsertModalityDto } from "./modalities.dto";
import { ModalitiesService } from "./modalities.service";

@Controller()
export class ModalitiesController {
  constructor(@Inject(ModalitiesService) private readonly modalities: ModalitiesService) {}

  /** Public: current slug of a modality address (old slugs resolve to the new one). */
  @Get("api/public/modalities/resolve/:slug")
  resolve(@Param("slug") slug: string) {
    return this.modalities.resolvePublicSlug(slug);
  }

  @Get("api/admin/modalities")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.modalidades")
  list() {
    return this.modalities.listAdmin();
  }

  @Get("api/admin/modalities/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.modalidades")
  getAdmin(@Param("id") id: string) {
    return this.modalities.getAdmin(id);
  }

  @Post("api/admin/modalities")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.modalidades")
  create(@Body() dto: UpsertModalityDto) {
    return this.modalities.create(dto);
  }

  @Put("api/admin/modalities/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.modalidades")
  update(@Param("id") id: string, @Body() dto: UpsertModalityDto) {
    return this.modalities.update(id, dto);
  }

  /** «Mostrar na página inicial» toggle from the list (max 3 → 409 with a pt-PT message). */
  @Patch("api/admin/modalities/:id/home")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.modalidades")
  setHomeFeatured(@Param("id") id: string, @Body() dto: SetHomeFeaturedDto) {
    return this.modalities.setHomeFeatured(id, dto);
  }

  @Delete("api/admin/modalities/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.modalidades")
  remove(@Param("id") id: string) {
    return this.modalities.remove(id);
  }
}
