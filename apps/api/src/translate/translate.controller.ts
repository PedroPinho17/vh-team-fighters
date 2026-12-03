import { Body, Controller, Inject, Post, UseGuards } from "@nestjs/common";
import { UserRole } from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { AdminTranslateDto } from "./translate.dto";
import { TranslateService } from "./translate.service";

@Controller()
export class TranslateController {
  constructor(@Inject(TranslateService) private readonly translate: TranslateService) {}

  @Post("api/admin/translate")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  async preview(@Body() dto: AdminTranslateDto) {
    const texts = await this.translate.translateForAdmin(dto.texts, dto.targetLocale);
    return { texts };
  }
}
