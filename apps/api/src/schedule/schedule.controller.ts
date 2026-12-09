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
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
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
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  listAdmin() {
    return this.scheduleService.listAdmin();
  }

  @Get("api/admin/schedule/:id")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  getAdmin(@Param("id") id: string) {
    return this.scheduleService.getAdmin(id);
  }

  @Post("api/admin/schedule")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  create(@Body() dto: UpsertSlotDto) {
    return this.scheduleService.create(dto);
  }

  /** Create one slot per weekday in a single transaction. */
  @Post("api/admin/schedule/bulk")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  createBulk(@Body() dto: BulkCreateSlotsDto) {
    return this.scheduleService.createBulk(dto);
  }

  @Put("api/admin/schedule/:id")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  update(@Param("id") id: string, @Body() dto: UpsertSlotDto) {
    return this.scheduleService.update(id, dto);
  }

  @Delete("api/admin/schedule/:id")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  remove(@Param("id") id: string) {
    return this.scheduleService.remove(id);
  }
}
