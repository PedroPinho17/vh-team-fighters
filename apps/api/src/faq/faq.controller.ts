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
import { RequirePermission, RequireBackoffice } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireModule } from "../modules/module.decorator";
import { ModuleFlagGuard } from "../modules/module-flag.guard";
import { UpsertFaqDto } from "./faq.dto";
import { FaqService } from "./faq.service";

@Controller()
export class FaqController {
  constructor(@Inject(FaqService) private readonly faq: FaqService) {}

  @Get("api/admin/faq")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.faq")
  @RequireModule("faq")
  list() {
    return this.faq.listAdmin();
  }

  @Get("api/admin/faq/:id")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.faq")
  @RequireModule("faq")
  getAdmin(@Param("id") id: string) {
    return this.faq.getAdmin(id);
  }

  @Post("api/admin/faq")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.faq")
  @RequireModule("faq")
  create(@Body() dto: UpsertFaqDto) {
    return this.faq.create(dto);
  }

  @Put("api/admin/faq/:id")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.faq")
  @RequireModule("faq")
  update(@Param("id") id: string, @Body() dto: UpsertFaqDto) {
    return this.faq.update(id, dto);
  }

  @Delete("api/admin/faq/:id")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.faq")
  @RequireModule("faq")
  remove(@Param("id") id: string) {
    return this.faq.remove(id);
  }
}
