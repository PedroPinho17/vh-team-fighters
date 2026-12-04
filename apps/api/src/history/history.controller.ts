import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Post,
  Put,
  UseGuards,
} from "@nestjs/common";
import { UserRole } from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { RequireModule } from "../modules/module.decorator";
import { ModuleFlagGuard } from "../modules/module-flag.guard";
import {
  ReorderHistoryDto,
  UpdateHistoryMetaDto,
  UpsertHistoryMilestoneDto,
} from "./history.dto";
import { HistoryService } from "./history.service";

@Controller()
export class HistoryController {
  constructor(@Inject(HistoryService) private readonly history: HistoryService) {}

  @Get("api/public/history")
  @UseGuards(ModuleFlagGuard)
  @RequireModule("history")
  getPublic() {
    return this.history.getPublic();
  }

  @Get("api/admin/history")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("history")
  getAdmin() {
    return this.history.getAdmin();
  }

  @Put("api/admin/history")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("history")
  updateMeta(@Body() dto: UpdateHistoryMetaDto) {
    return this.history.updateMeta(dto);
  }

  @Post("api/admin/history/milestones")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("history")
  createMilestone(@Body() dto: UpsertHistoryMilestoneDto) {
    return this.history.createMilestone(dto);
  }

  @Put("api/admin/history/milestones/reorder")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("history")
  reorder(@Body() dto: ReorderHistoryDto) {
    return this.history.reorder(dto);
  }

  @Put("api/admin/history/milestones/:id")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("history")
  updateMilestone(@Param("id") id: string, @Body() dto: UpsertHistoryMilestoneDto) {
    return this.history.updateMilestone(id, dto);
  }

  @Delete("api/admin/history/milestones/:id")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("history")
  removeMilestone(@Param("id") id: string) {
    return this.history.removeMilestone(id);
  }
}
