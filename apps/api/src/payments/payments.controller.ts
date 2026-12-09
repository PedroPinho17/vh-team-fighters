import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Query,
  UseGuards,
} from "@nestjs/common";
import { UserRole } from "@vh/database";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { RequirePermission, RequireBackoffice } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import { UpdatePaymentDto } from "./payments.dto";
import { PaymentsService } from "./payments.service";

@Controller("api/admin/payments")
@UseGuards(AdminGuard, PermissionGuard)
@RequirePermission("clube.pagamentos")
export class PaymentsController {
  constructor(@Inject(PaymentsService) private readonly payments: PaymentsService) {}

  @Get()
  list(
    @Query("chargeId") chargeId?: string,
    @Query("memberId") memberId?: string,
    @Query("method") method?: string,
    @Query("kind") kind?: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("search") search?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
  ) {
    return this.payments.list({ chargeId, memberId, method, kind, from, to, search, page, limit });
  }

  @Patch(":id")
  update(
    @Param("id") id: string,
    @Body() dto: UpdatePaymentDto,
    @CurrentUser() user: SessionUser,
  ) {
    return this.payments.updatePayment(id, dto, { id: user.id, role: user.role });
  }

  @Delete(":id")
  voidPayment(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    return this.payments.voidPayment(id, { id: user.id, role: user.role });
  }
}
