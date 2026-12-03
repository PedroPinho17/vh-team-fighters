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
import { UserRole } from "@vh/database";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { ConvertEnrollmentDto, PatchMemberDto, UpsertMemberDto } from "./members.dto";
import { MembersService } from "./members.service";

@Controller()
export class MembersController {
  constructor(@Inject(MembersService) private readonly members: MembersService) {}

  @Get("api/admin/members")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  list(
    @Query("type") type?: string,
    @Query("status") status?: string,
    @Query("planId") planId?: string,
    @Query("search") search?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
  ) {
    return this.members.list({ type, status, planId, search, page, limit });
  }

  @Get("api/admin/members/:id")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  get(@Param("id") id: string) {
    return this.members.get(id);
  }

  @Get("api/admin/members/:id/history")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  history(@Param("id") id: string, @Query("limit") limit?: string) {
    return this.members.history(id, limit);
  }

  @Post("api/admin/members")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  create(@Body() dto: UpsertMemberDto) {
    return this.members.create(dto);
  }

  @Patch("api/admin/members/:id")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  patch(
    @Param("id") id: string,
    @Body() dto: PatchMemberDto,
    @CurrentUser() user: SessionUser,
  ) {
    return this.members.patch(id, dto, { id: user.id, role: user.role });
  }

  @Delete("api/admin/members/:id")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  remove(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    return this.members.remove(id, { id: user.id, role: user.role });
  }

  @Post("api/admin/enrollments/:id/convert-to-athlete")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  convert(
    @Param("id") id: string,
    @Body() dto: ConvertEnrollmentDto,
    @CurrentUser() user: SessionUser,
  ) {
    return this.members.convertEnrollment(id, dto, { id: user.id, role: user.role });
  }
}
