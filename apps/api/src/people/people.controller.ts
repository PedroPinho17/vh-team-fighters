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
import { PersonRole, UserRole } from "@vh/database";
import { PeopleService } from "./people.service";
import { SetPersonHomeFeaturedDto, UpsertPersonDto } from "./people.dto";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { AdminGuard } from "../auth/auth.guard";

@Controller()
export class PeopleController {
  constructor(@Inject(PeopleService) private readonly peopleService: PeopleService) {}

  @Get("api/public/people")
  listPublic(@Query("role") role?: PersonRole, @Query("modality") modality?: string) {
    return this.peopleService.listPublic(role, modality);
  }

  @Get("api/admin/people")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  listAdmin() {
    return this.peopleService.listAdmin();
  }

  @Get("api/admin/people/:id")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  get(@Param("id") id: string) {
    return this.peopleService.get(id);
  }

  @Post("api/admin/people")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  create(@Body() dto: UpsertPersonDto) {
    return this.peopleService.create(dto);
  }

  @Put("api/admin/people/:id")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  update(@Param("id") id: string, @Body() dto: UpsertPersonDto) {
    return this.peopleService.update(id, dto);
  }

  /** «Mostrar na página inicial» toggle (max 3 per role → 409 with a pt-PT message). */
  @Patch("api/admin/people/:id/home")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  setHomeFeatured(@Param("id") id: string, @Body() dto: SetPersonHomeFeaturedDto) {
    return this.peopleService.setHomeFeatured(id, dto);
  }

  @Delete("api/admin/people/:id")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  remove(@Param("id") id: string) {
    return this.peopleService.remove(id);
  }
}
