import { Body, Controller, Inject, Post, UseGuards } from "@nestjs/common";
import { UserRole } from "@vh/database";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { RequirePermission, RequireBackoffice } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import { ModuleFlagGuard } from "../modules/module-flag.guard";
import { RequireModule } from "../modules/module.decorator";
import { RunRemindersDto } from "./reminders.dto";
import { RemindersService } from "./reminders.service";

@Controller("api/admin/reminders")
export class RemindersController {
  constructor(@Inject(RemindersService) private readonly reminders: RemindersService) {}

  @Post("run")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("clube.pagamentos")
  @RequireModule("email_reminders")
  run(@Body() dto: RunRemindersDto, @CurrentUser() user: SessionUser) {
    return this.reminders.run(dto ?? {}, { id: user.id, role: user.role });
  }
}
