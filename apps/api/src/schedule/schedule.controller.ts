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
import { ScheduleService } from "./schedule.service";
import { BulkCreateSlotsDto, UpsertSlotDto } from "./schedule.dto";
import { RequirePermission, RequireBackoffice } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import { UserRole } from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";

@Controller()
export class ScheduleController {
  constructor(@Inject(ScheduleService) private readonly scheduleService: ScheduleService) {}

  @Get("api/public/schedule")
  listPublic() {
    return this.scheduleService.listPublic();
  }

  @Get("api/admin/schedule")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.horarios")
  listAdmin() {
    return this.scheduleService.listAdmin();
  }

  @Get("api/admin/schedule/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.horarios")
  getAdmin(@Param("id") id: string) {
    return this.scheduleService.getAdmin(id);
  }

  @Post("api/admin/schedule")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.horarios")
  create(@Body() dto: UpsertSlotDto) {
    return this.scheduleService.create(dto);
  }

  /** Create one slot per weekday in a single transaction. */
  @Post("api/admin/schedule/bulk")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.horarios")
  createBulk(@Body() dto: BulkCreateSlotsDto) {
    return this.scheduleService.createBulk(dto);
  }

  @Put("api/admin/schedule/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.horarios")
  update(@Param("id") id: string, @Body() dto: UpsertSlotDto) {
    return this.scheduleService.update(id, dto);
  }

  @Delete("api/admin/schedule/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.horarios")
  remove(@Param("id") id: string) {
    return this.scheduleService.remove(id);
  }
}
