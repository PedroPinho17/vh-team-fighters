import { Controller, Get, Inject, Query, UseGuards } from "@nestjs/common";
import { AdminGuard } from "../auth/auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermission } from "../auth/require-permission.decorator";
import { AnalyticsService } from "./analytics.service";

@Controller("api/admin/analytics")
@UseGuards(AdminGuard, PermissionGuard)
@RequirePermission("clube.estatisticas")
export class AnalyticsController {
  constructor(@Inject(AnalyticsService) private readonly analytics: AnalyticsService) {}

  @Get("club")
  getClub(@Query("months") months?: string) {
    return this.analytics.getClubAnalytics(months);
  }
}
