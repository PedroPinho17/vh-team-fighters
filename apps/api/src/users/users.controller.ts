import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { RequirePermission } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import { CreateUserDto, UpdateUserDto } from "./users.dto";
import { UsersService } from "./users.service";

@Controller("api/admin/users")
@UseGuards(AdminGuard, PermissionGuard)
@RequirePermission("sistema.utilizadores")
export class UsersController {
  constructor(@Inject(UsersService) private readonly users: UsersService) {}

  @Get()
  list(
    @Query("q") q?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("role") role?: string,
    @Query("active") active?: string,
  ) {
    return this.users.list({ q, page, limit, role, active });
  }

  @Get(":id")
  get(@Param("id") id: string) {
    return this.users.get(id);
  }

  @Post()
  create(@Body() dto: CreateUserDto, @CurrentUser() actor: SessionUser) {
    return this.users.create(dto, { id: actor.id, role: actor.role });
  }

  @Patch(":id")
  update(@Param("id") id: string, @Body() dto: UpdateUserDto, @CurrentUser() actor: SessionUser) {
    return this.users.update(id, dto, { id: actor.id, role: actor.role });
  }

  @Delete(":id")
  remove(@Param("id") id: string, @CurrentUser() actor: SessionUser) {
    return this.users.remove(id, { id: actor.id, role: actor.role });
  }

  @Post(":id/two-factor/reset")
  resetTwoFactor(@Param("id") id: string, @CurrentUser() actor: SessionUser) {
    return this.users.resetTwoFactor(id, { id: actor.id, role: actor.role });
  }

  @Post(":id/reset-password")
  resetPassword(@Param("id") id: string, @CurrentUser() actor: SessionUser) {
    return this.users.resetPassword(id, { id: actor.id, role: actor.role });
  }
}
