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
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { RequireModule } from "../modules/module.decorator";
import { ModuleFlagGuard } from "../modules/module-flag.guard";
import { UpsertSponsorDto } from "./sponsors.dto";
import { SponsorsService } from "./sponsors.service";

@Controller()
export class SponsorsController {
  constructor(@Inject(SponsorsService) private readonly sponsors: SponsorsService) {}

  @Get("api/public/sponsors")
  @UseGuards(ModuleFlagGuard)
  @RequireModule("sponsors")
  listPublic() {
    return this.sponsors.listPublic();
  }

  @Get("api/admin/sponsors")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("sponsors")
  list(@CurrentUser() user: SessionUser) {
    return this.sponsors.listAdmin(user.role as UserRole);
  }

  @Get("api/admin/sponsors/:id")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("sponsors")
  getAdmin(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    return this.sponsors.getAdmin(id, user.role as UserRole);
  }

  @Post("api/admin/sponsors")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("sponsors")
  create(@Body() dto: UpsertSponsorDto, @CurrentUser() user: SessionUser) {
    return this.sponsors.create(dto, user.role as UserRole);
  }

  @Put("api/admin/sponsors/:id")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("sponsors")
  update(
    @Param("id") id: string,
    @Body() dto: UpsertSponsorDto,
    @CurrentUser() user: SessionUser,
  ) {
    return this.sponsors.update(id, dto, user.role as UserRole);
  }

  /** Deleting removes the contract data EDITOR cannot see, so ADMIN+ only. */
  @Delete("api/admin/sponsors/:id")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @RequireModule("sponsors")
  remove(@Param("id") id: string) {
    return this.sponsors.remove(id);
  }
}
