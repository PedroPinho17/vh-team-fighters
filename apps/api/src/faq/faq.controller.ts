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
import { UpsertFaqDto } from "./faq.dto";
import { FaqService } from "./faq.service";

@Controller()
export class FaqController {
  constructor(@Inject(FaqService) private readonly faq: FaqService) {}

  @Get("api/admin/faq")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("faq")
  list() {
    return this.faq.listAdmin();
  }

  @Get("api/admin/faq/:id")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("faq")
  getAdmin(@Param("id") id: string) {
    return this.faq.getAdmin(id);
  }

  @Post("api/admin/faq")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("faq")
  create(@Body() dto: UpsertFaqDto) {
    return this.faq.create(dto);
  }

  @Put("api/admin/faq/:id")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("faq")
  update(@Param("id") id: string, @Body() dto: UpsertFaqDto) {
    return this.faq.update(id, dto);
  }

  @Delete("api/admin/faq/:id")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("faq")
  remove(@Param("id") id: string) {
    return this.faq.remove(id);
  }
}
