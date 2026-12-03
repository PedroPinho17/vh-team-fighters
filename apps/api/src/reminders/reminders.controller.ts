import { Body, Controller, Inject, Post, UseGuards } from "@nestjs/common";
import { UserRole } from "@vh/database";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { ModuleFlagGuard } from "../modules/module-flag.guard";
import { RequireModule } from "../modules/module.decorator";
import { RunRemindersDto } from "./reminders.dto";
import { RemindersService } from "./reminders.service";

@Controller("api/admin/reminders")
export class RemindersController {
  constructor(@Inject(RemindersService) private readonly reminders: RemindersService) {}

  @Post("run")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @RequireModule("email_reminders")
  run(@Body() dto: RunRemindersDto, @CurrentUser() user: SessionUser) {
    return this.reminders.run(dto ?? {}, { id: user.id, role: user.role });
  }
}
