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
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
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
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  list() {
    return this.modalities.listAdmin();
  }

  @Get("api/admin/modalities/:id")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  getAdmin(@Param("id") id: string) {
    return this.modalities.getAdmin(id);
  }

  @Post("api/admin/modalities")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  create(@Body() dto: UpsertModalityDto) {
    return this.modalities.create(dto);
  }

  @Put("api/admin/modalities/:id")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  update(@Param("id") id: string, @Body() dto: UpsertModalityDto) {
    return this.modalities.update(id, dto);
  }

  /** «Mostrar na página inicial» toggle from the list (max 3 → 409 with a pt-PT message). */
  @Patch("api/admin/modalities/:id/home")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  setHomeFeatured(@Param("id") id: string, @Body() dto: SetHomeFeaturedDto) {
    return this.modalities.setHomeFeatured(id, dto);
  }

  @Delete("api/admin/modalities/:id")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  remove(@Param("id") id: string) {
    return this.modalities.remove(id);
  }
}
