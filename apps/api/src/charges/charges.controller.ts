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
import { RequirePermission, RequireBackoffice } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import {
  CreateOneOffChargeDto,
  EnsureMonthlyDto,
  GenerateChargesDto,
  OverrideChargeAmountDto,
  RecordMemberPaymentDto,
  RecordPaymentDto,
  UpdateChargeDto,
  WaiveChargeDto,
} from "./charges.dto";
import { ChargesService } from "./charges.service";

const actorOf = (user: SessionUser) => ({ id: user.id, role: user.role });

@Controller("api/admin/charges")
@UseGuards(AdminGuard, PermissionGuard)
@RequirePermission("clube.pagamentos")
export class ChargesController {
  constructor(@Inject(ChargesService) private readonly charges: ChargesService) {}

  @Post("generate")
  generate(@Body() dto: GenerateChargesDto, @CurrentUser() user: SessionUser) {
    return this.charges.generate(dto, actorOf(user));
  }

  @Post("ensure-monthly")
  ensureMonthly(@Body() dto: EnsureMonthlyDto, @CurrentUser() user: SessionUser) {
    return this.charges.ensureMonthly(dto.period, actorOf(user));
  }

  @Post("pay-member")
  payMember(@Body() dto: RecordMemberPaymentDto, @CurrentUser() user: SessionUser) {
    return this.charges.recordMemberPayment(dto, actorOf(user));
  }

  @Get()
  list(
    @Query("period") period?: string,
    @Query("kind") kind?: string,
    @Query("status") status?: string,
    @Query("overdueOnly") overdueOnly?: string,
    @Query("memberId") memberId?: string,
    @Query("search") search?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
  ) {
    return this.charges.list({ period, kind, status, overdueOnly, memberId, search, page, limit });
  }

  @Get("summary")
  summary(@Query("period") period?: string, @Query("kind") kind?: string) {
    return this.charges.summary({ period, kind });
  }

  @Get("export")
  async exportFile(
    @Res({ passthrough: true }) res: Response,
    @CurrentUser() user: SessionUser,
    @Query("format") format?: string,
    @Query("period") period?: string,
    @Query("kind") kind?: string,
    @Query("status") status?: string,
    @Query("overdueOnly") overdueOnly?: string,
    @Query("memberId") memberId?: string,
    @Query("search") search?: string,
  ) {
    const file = await this.charges.exportCharges(
      { format, period, kind, status, overdueOnly, memberId, search },
      actorOf(user),
    );
    res.setHeader("Content-Type", file.contentType);
    res.setHeader("Content-Disposition", `attachment; filename="${file.filename}"`);
    res.setHeader("Cache-Control", "no-store");
    // true when the export hit EXPORT_MAX_ROWS (5000) and was cut short.
    res.setHeader("X-Export-Truncated", file.truncated ? "true" : "false");
    return new StreamableFile(file.buffer);
  }

  @Post("one-off")
  createOneOff(@Body() dto: CreateOneOffChargeDto, @CurrentUser() user: SessionUser) {
    return this.charges.createOneOff(dto, actorOf(user));
  }

  @Patch(":id")
  update(
    @Param("id") id: string,
    @Body() dto: UpdateChargeDto,
    @CurrentUser() user: SessionUser,
  ) {
    return this.charges.update(id, dto, actorOf(user));
  }

  @Delete(":id")
  remove(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    return this.charges.remove(id, actorOf(user));
  }

  @Patch(":id/override")
  overrideAmount(
    @Param("id") id: string,
    @Body() dto: OverrideChargeAmountDto,
    @CurrentUser() user: SessionUser,
  ) {
    return this.charges.overrideAmount(id, dto, actorOf(user));
  }

  @Patch(":id/waive")
  waive(
    @Param("id") id: string,
    @Body() dto: WaiveChargeDto,
    @CurrentUser() user: SessionUser,
  ) {
    return this.charges.waive(id, dto, actorOf(user));
  }

  @Post(":id/payments")
  recordPayment(
    @Param("id") id: string,
    @Body() dto: RecordPaymentDto,
    @CurrentUser() user: SessionUser,
  ) {
    return this.charges.recordPayment(id, dto, actorOf(user));
  }
}
