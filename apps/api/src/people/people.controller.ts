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
import { PersonRole, UserRole } from "@vh/database";
import { PeopleService } from "./people.service";
import { UpsertPersonDto } from "./people.dto";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { AdminGuard } from "../auth/auth.guard";

@Controller()
export class PeopleController {
  constructor(private readonly peopleService: PeopleService) {}

  @Get("api/public/people")
  listPublic(@Query("role") role?: PersonRole) {
    return this.peopleService.listPublic(role);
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

  @Delete("api/admin/people/:id")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  remove(@Param("id") id: string) {
    return this.peopleService.remove(id);
  }
}
