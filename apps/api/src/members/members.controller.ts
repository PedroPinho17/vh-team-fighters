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
  Res,
  StreamableFile,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { UserRole } from "@vh/database";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { PatchMemberDto, PermanentDeleteMemberDto, UpsertMemberDto } from "./members.dto";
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
    @Query("period") period?: string,
    @Query("paymentStatus") paymentStatus?: string,
  ) {
    return this.members.list({ type, status, planId, search, page, limit, period, paymentStatus });
  }

  @Get("api/admin/members/export")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  async exportFile(
    @Res({ passthrough: true }) res: Response,
    @CurrentUser() user: SessionUser,
    @Query("format") format?: string,
    @Query("type") type?: string,
    @Query("status") status?: string,
    @Query("planId") planId?: string,
    @Query("search") search?: string,
    @Query("period") period?: string,
    @Query("paymentStatus") paymentStatus?: string,
  ) {
    const file = await this.members.exportMembers(
      { format, type, status, planId, search, period, paymentStatus },
      { id: user.id, role: user.role },
    );
    res.setHeader("Content-Type", file.contentType);
    res.setHeader("Content-Disposition", `attachment; filename="${file.filename}"`);
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Export-Truncated", file.truncated ? "true" : "false");
    return new StreamableFile(file.buffer);
  }

  /** Monthly price of the chosen modalities and the first payment («Novo atleta» summary). */
  @Get("api/admin/members/pricing")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  pricing(@Query("modalityIds") modalityIds?: string, @Query("planId") planId?: string) {
    return this.members.pricing(modalityIds, planId);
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
  create(@Body() dto: UpsertMemberDto, @CurrentUser() user: SessionUser) {
    return this.members.create(dto, { id: user.id, role: user.role });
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

  /** Permanent erase of an archived (LEFT) athlete — SUPER_ADMIN only; body must confirm the name.
   * Declared before `DELETE :id` so Nest does not treat `…/permanent` as an id. */
  @Delete("api/admin/members/:id/permanent")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN)
  removePermanently(
    @Param("id") id: string,
    @Body() dto: PermanentDeleteMemberDto,
    @CurrentUser() user: SessionUser,
  ) {
    return this.members.removePermanently(id, dto, { id: user.id, role: user.role });
  }

  @Delete("api/admin/members/:id")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  remove(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    return this.members.remove(id, { id: user.id, role: user.role });
  }
}
