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
  Query,
  UseGuards,
} from "@nestjs/common";
import { PersonRole } from "@vh/database";
import { PeopleService } from "./people.service";
import { SetPersonHomeFeaturedDto, UpsertPersonDto } from "./people.dto";
import { RequirePermission, RequireBackoffice } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import { AdminGuard } from "../auth/auth.guard";

@Controller()
export class PeopleController {
  constructor(@Inject(PeopleService) private readonly peopleService: PeopleService) {}

  @Get("api/public/people")
  listPublic(@Query("role") role?: PersonRole, @Query("modality") modality?: string) {
    return this.peopleService.listPublic(role, modality);
  }

  @Get("api/admin/people")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.people")
  listAdmin() {
    return this.peopleService.listAdmin();
  }

  @Get("api/admin/people/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.people")
  get(@Param("id") id: string) {
    return this.peopleService.get(id);
  }

  @Post("api/admin/people")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.people")
  create(@Body() dto: UpsertPersonDto) {
    return this.peopleService.create(dto);
  }

  @Put("api/admin/people/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.people")
  update(@Param("id") id: string, @Body() dto: UpsertPersonDto) {
    return this.peopleService.update(id, dto);
  }

  /** «Mostrar na página inicial» toggle (max 3 per role → 409 with a pt-PT message). */
  @Patch("api/admin/people/:id/home")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.people")
  setHomeFeatured(@Param("id") id: string, @Body() dto: SetPersonHomeFeaturedDto) {
    return this.peopleService.setHomeFeatured(id, dto);
  }

  @Delete("api/admin/people/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.people")
  remove(@Param("id") id: string) {
    return this.peopleService.remove(id);
  }
}
