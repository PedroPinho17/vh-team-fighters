import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Post,
  Query,
  Res,
  StreamableFile,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { UserRole } from "@vh/database";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { RequirePermission, RequireBackoffice } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireModule } from "../modules/module.decorator";
import { ModuleFlagGuard } from "../modules/module-flag.guard";
import { BulkLegacyDto } from "./registrations.dto";
import { RegistrationsService } from "./registrations.service";

const actorOf = (user: SessionUser) => ({ id: user.id, role: user.role });

/**
 * «Inscritos»: same access as payments (ADMIN / SUPER_ADMIN, «payments» module on).
 * EDITOR and NONE get 403; without a session, 401.
 */
@Controller("api/admin/registrations")
@UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("clube.inscritos")
@RequireModule("payments")
export class RegistrationsController {
  constructor(@Inject(RegistrationsService) private readonly registrations: RegistrationsService) {}

  @Get()
  list(
    @Query("status") status?: string,
    @Query("modalityId") modalityId?: string,
    @Query("memberStatus") memberStatus?: string,
    @Query("search") search?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
  ) {
    return this.registrations.list({ status, modalityId, memberStatus, search, page, limit });
  }

  @Get("export.csv")
  exportCsv(
    @Res({ passthrough: true }) res: Response,
    @CurrentUser() user: SessionUser,
    @Query("status") status?: string,
    @Query("modalityId") modalityId?: string,
    @Query("memberStatus") memberStatus?: string,
    @Query("search") search?: string,
  ) {
    return this.download("csv", res, user, { status, modalityId, memberStatus, search });
  }

  @Get("export.pdf")
  exportPdf(
    @Res({ passthrough: true }) res: Response,
    @CurrentUser() user: SessionUser,
    @Query("status") status?: string,
    @Query("modalityId") modalityId?: string,
    @Query("memberStatus") memberStatus?: string,
    @Query("search") search?: string,
  ) {
    return this.download("pdf", res, user, { status, modalityId, memberStatus, search });
  }

  @Post("legacy")
  markLegacyBulk(@Body() dto: BulkLegacyDto, @CurrentUser() user: SessionUser) {
    return this.registrations.markLegacyBulk(dto.memberIds, actorOf(user));
  }

  @Post(":memberId/legacy")
  markLegacy(@Param("memberId") memberId: string, @CurrentUser() user: SessionUser) {
    return this.registrations.markLegacy(memberId, actorOf(user));
  }

  @Delete(":memberId/legacy")
  undoLegacy(@Param("memberId") memberId: string, @CurrentUser() user: SessionUser) {
    return this.registrations.undoLegacy(memberId, actorOf(user));
  }

  private async download(
    format: "csv" | "pdf",
    res: Response,
    user: SessionUser,
    filters: { status?: string; modalityId?: string; memberStatus?: string; search?: string },
  ) {
    const file = await this.registrations.exportFile(format, filters, actorOf(user));
    res.setHeader("Content-Type", file.contentType);
    res.setHeader("Content-Disposition", `attachment; filename="${file.filename}"`);
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Export-Truncated", file.truncated ? "true" : "false");
    return new StreamableFile(file.buffer);
  }
}
