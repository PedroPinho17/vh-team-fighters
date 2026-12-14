import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { EnrollmentsService } from "./enrollments.service";
import {
  AdminCreateEnrollmentDto,
  AdminUpdateEnrollmentDto,
  CreateEnrollmentDto,
  UpdateEnrollmentStatusDto,
} from "./enrollments.dto";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { RequirePermission } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireModule } from "../modules/module.decorator";
import { ModuleFlagGuard } from "../modules/module-flag.guard";
import { clientIp } from "../common/rate-limit";

@Controller()
export class EnrollmentsController {
  constructor(
    @Inject(EnrollmentsService) private readonly enrollmentsService: EnrollmentsService,
  ) {}

  @Post("api/public/enrollments")
  @UseGuards(ModuleFlagGuard)
  @RequireModule("enrollments")
  create(@Body() dto: CreateEnrollmentDto, @Req() req: Parameters<typeof clientIp>[0]) {
    return this.enrollmentsService.create(dto, clientIp(req));
  }

  @Get("api/admin/enrollments")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("clube.pedidos_inscricao")
  @RequireModule("enrollments")
  listAdmin(@Query("page") page?: string, @Query("limit") limit?: string) {
    return this.enrollmentsService.listAdmin(page, limit);
  }

  /** Before :id, so «pending-count» is not read as an id. */
  @Get("api/admin/enrollments/pending-count")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("clube.pedidos_inscricao")
  @RequireModule("enrollments")
  pendingCount() {
    return this.enrollmentsService.pendingCount();
  }

  @Post("api/admin/enrollments")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("clube.pedidos_inscricao")
  @RequireModule("enrollments")
  createAdmin(@Body() dto: AdminCreateEnrollmentDto, @CurrentUser() user: SessionUser) {
    return this.enrollmentsService.createAdmin(dto, { id: user.id, role: user.role });
  }

  @Get("api/admin/enrollments/:id")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("clube.pedidos_inscricao")
  @RequireModule("enrollments")
  getAdmin(@Param("id") id: string) {
    return this.enrollmentsService.getById(id);
  }

  @Patch("api/admin/enrollments/:id")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("clube.pedidos_inscricao")
  @RequireModule("enrollments")
  updateAdmin(
    @Param("id") id: string,
    @Body() dto: AdminUpdateEnrollmentDto,
    @CurrentUser() user: SessionUser,
  ) {
    return this.enrollmentsService.updateAdmin(id, dto, { id: user.id, role: user.role });
  }

  @Delete("api/admin/enrollments/:id")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("clube.pedidos_inscricao")
  @RequireModule("enrollments")
  removeAdmin(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    return this.enrollmentsService.removeAdmin(id, { id: user.id, role: user.role });
  }

  @Patch("api/admin/enrollments/:id/status")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("clube.pedidos_inscricao")
  @RequireModule("enrollments")
  updateStatus(@Param("id") id: string, @Body() dto: UpdateEnrollmentStatusDto) {
    return this.enrollmentsService.updateStatus(id, dto);
  }

  @Post("api/admin/enrollments/:id/retry")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("clube.pedidos_inscricao")
  @RequireModule("enrollments")
  retry(@Param("id") id: string) {
    return this.enrollmentsService.retryEmail(id);
  }

  @Get("api/admin/enrollments/:id/gdpr-export")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("clube.pedidos_inscricao")
  @RequireModule("enrollments")
  async gdprExport(@Param("id") id: string, @Res({ passthrough: true }) res: Response) {
    const payload = await this.enrollmentsService.exportGdpr(id);
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="gdpr-export-enrollment-${id}.json"`,
    );
    return payload;
  }

  @Post("api/admin/enrollments/:id/gdpr-erase")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("clube.pedidos_inscricao")
  @RequireModule("enrollments")
  erase(
    @Param("id") id: string,
    @Body() body: { confirm?: boolean },
    @CurrentUser() user: SessionUser,
  ) {
    if (body?.confirm !== true) {
      throw new BadRequestException("confirm: true é obrigatório");
    }
    return this.enrollmentsService.eraseGdpr(id, { id: user.id, role: user.role });
  }
}
