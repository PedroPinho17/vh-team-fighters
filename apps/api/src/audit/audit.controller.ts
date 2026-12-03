import { Controller, Get, Inject, Query, UseGuards } from "@nestjs/common";
import { UserRole } from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { AuditService } from "../billing/audit.service";
import { parsePagination } from "../billing/pagination";

@Controller("api/admin/audit-logs")
@UseGuards(AdminGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
export class AuditController {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  @Get()
  list(
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("entityType") entityType?: string,
    @Query("action") action?: string,
    @Query("actorUserId") actorUserId?: string,
  ) {
    const p = parsePagination(page, limit, { defaultLimit: 50 });
    return this.audit.list({
      page: p.page,
      limit: p.limit,
      entityType: entityType || undefined,
      action: action || undefined,
      actorUserId: actorUserId || undefined,
    });
  }
}
