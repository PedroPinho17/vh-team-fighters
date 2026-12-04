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
import { PlanKind, UserRole } from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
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
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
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
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  getAdmin(@Param("id") id: string) {
    return this.plans.getAdmin(id);
  }

  @Post("api/admin/plans")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  create(@Body() dto: UpsertPlanDto) {
    return this.plans.create(dto);
  }

  @Patch("api/admin/plans/:id")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  patch(@Param("id") id: string, @Body() dto: PatchPlanDto) {
    return this.plans.patch(id, dto);
  }

  @Delete("api/admin/plans/:id")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  remove(@Param("id") id: string) {
    return this.plans.remove(id);
  }
}
