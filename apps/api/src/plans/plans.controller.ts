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
import { PlanKind } from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { RequirePermission, RequireBackoffice } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import { PatchPlanDto, UpsertPlanDto } from "./plans.dto";
import { PlansService } from "./plans.service";

@Controller()
export class PlansController {
  constructor(@Inject(PlansService) private readonly plans: PlansService) {}

  @Get("api/public/plans")
  listPublic() {
    return this.plans.listPublic();
  }

  @Get("api/admin/plans")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("clube.planos")
  listAdmin(
    @Query("kind") kind?: PlanKind,
    @Query("active") active?: string,
  ) {
    return this.plans.listAdmin({
      kind,
      active: active === undefined ? undefined : active === "true",
    });
  }

  @Get("api/admin/plans/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("clube.planos")
  getAdmin(@Param("id") id: string) {
    return this.plans.getAdmin(id);
  }

  @Post("api/admin/plans")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("clube.planos")
  create(@Body() dto: UpsertPlanDto) {
    return this.plans.create(dto);
  }

  @Patch("api/admin/plans/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("clube.planos")
  patch(@Param("id") id: string, @Body() dto: PatchPlanDto) {
    return this.plans.patch(id, dto);
  }

  @Delete("api/admin/plans/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("clube.planos")
  remove(@Param("id") id: string) {
    return this.plans.remove(id);
  }
}
