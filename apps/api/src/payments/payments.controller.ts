import { Controller, Delete, Get, Inject, Param, Query, UseGuards } from "@nestjs/common";
import { UserRole } from "@vh/database";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { PaymentsService } from "./payments.service";

@Controller("api/admin/payments")
@UseGuards(AdminGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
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

  @Delete(":id")
  voidPayment(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    return this.payments.voidPayment(id, { id: user.id, role: user.role });
  }
}
