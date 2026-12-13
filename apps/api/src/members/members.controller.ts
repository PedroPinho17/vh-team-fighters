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
  Res,
  StreamableFile,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { RequirePermission } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import {
  AnonymiseMemberDto,
  PatchMemberDto,
  PermanentDeleteMemberDto,
  PublicationConsentDto,
  UpsertMemberDto,
} from "./members.dto";
import { MembersService } from "./members.service";
import { MemberGdprService } from "./member-gdpr.service";

@Controller()
export class MembersController {
  constructor(
    @Inject(MembersService) private readonly members: MembersService,
    @Inject(MemberGdprService) private readonly gdpr: MemberGdprService,
  ) {}

  @Get("api/admin/members")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("clube.atletas")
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
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("clube.atletas")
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
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("clube.atletas")
  pricing(@Query("modalityIds") modalityIds?: string, @Query("planId") planId?: string) {
    return this.members.pricing(modalityIds, planId);
  }

  /** RGPD art. 15 / 20: every record about the athlete (JSON or CSV), audited. */
  @Get("api/admin/members/:id/gdpr-export")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("clube.atletas")
  async gdprExport(
    @Param("id") id: string,
    @Res({ passthrough: true }) res: Response,
    @CurrentUser() user: SessionUser,
    @Query("format") format?: string,
  ) {
    const file = await this.gdpr.export(id, format, { id: user.id, role: user.role });
    res.setHeader("Content-Type", file.contentType);
    res.setHeader("Content-Disposition", `attachment; filename="${file.filename}"`);
    res.setHeader("Cache-Control", "no-store");
    return new StreamableFile(Buffer.from(file.body, "utf8"));
  }

  /** RGPD art. 17: removes personal data, keeps the (anonymised) financial history. */
  @Post("api/admin/members/:id/anonymise")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("clube.atletas")
  anonymise(
    @Param("id") id: string,
    @Body() dto: AnonymiseMemberDto,
    @CurrentUser() user: SessionUser,
  ) {
    return this.gdpr.anonymise(id, dto.confirmName, { id: user.id, role: user.role });
  }

  /** Consent to show the athlete's graduations on the public site (date and who gave it). */
  @Put("api/admin/members/:id/publication-consent")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("clube.atletas")
  publicationConsent(
    @Param("id") id: string,
    @Body() dto: PublicationConsentDto,
    @CurrentUser() user: SessionUser,
  ) {
    return this.gdpr.setPublicationConsent(id, dto, { id: user.id, role: user.role });
  }

  @Get("api/admin/members/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("clube.atletas")
  get(@Param("id") id: string) {
    return this.members.get(id);
  }

  @Get("api/admin/members/:id/history")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("clube.atletas")
  history(@Param("id") id: string, @Query("limit") limit?: string) {
    return this.members.history(id, limit);
  }

  @Post("api/admin/members")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("clube.atletas")
  create(@Body() dto: UpsertMemberDto, @CurrentUser() user: SessionUser) {
    return this.members.create(dto, { id: user.id, role: user.role });
  }

  @Patch("api/admin/members/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("clube.atletas")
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
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("clube.atletas.eliminar_definitivo")
  removePermanently(
    @Param("id") id: string,
    @Body() dto: PermanentDeleteMemberDto,
    @CurrentUser() user: SessionUser,
  ) {
    return this.members.removePermanently(id, dto, { id: user.id, role: user.role });
  }

  @Delete("api/admin/members/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("clube.atletas")
  remove(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    return this.members.remove(id, { id: user.id, role: user.role });
  }
}