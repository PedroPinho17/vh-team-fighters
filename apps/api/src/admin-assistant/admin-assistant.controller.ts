import { Body, Controller, Inject, Post, UseGuards } from "@nestjs/common";
import { UserRole } from "@vh/database";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { RequirePermission, RequireBackoffice } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import { ModuleFlagGuard } from "../modules/module-flag.guard";
import { RequireModule } from "../modules/module.decorator";
import { AdminAssistantService } from "./admin-assistant.service";
import { AssistantQueryDto } from "./admin-assistant.dto";

@Controller("api/admin/assistant")
@UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("clube.assistente")
@RequireModule("admin_assistant")
export class AdminAssistantController {
  constructor(@Inject(AdminAssistantService) private readonly assistant: AdminAssistantService) {}

  @Post("query")
  query(@Body() dto: AssistantQueryDto, @CurrentUser() user: SessionUser) {
    return this.assistant.query(dto.question, {
      id: user.id,
      role: user.role ?? "NONE",
    });
  }
}
