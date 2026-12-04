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
import { UpsertAssociationPostDto } from "./associacao.dto";
import { AssociacaoService } from "./associacao.service";

@Controller()
export class AssociacaoController {
  constructor(@Inject(AssociacaoService) private readonly associacao: AssociacaoService) {}

  @Get("api/public/associacao")
  @UseGuards(ModuleFlagGuard)
  @RequireModule("association")
  getPublic() {
    return this.associacao.getPublic();
  }

  @Get("api/admin/associacao")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("association")
  list() {
    return this.associacao.listAdmin();
  }

  @Get("api/admin/associacao/:id")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("association")
  getAdmin(@Param("id") id: string) {
    return this.associacao.getAdmin(id);
  }

  @Post("api/admin/associacao")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("association")
  create(@Body() dto: UpsertAssociationPostDto) {
    return this.associacao.create(dto);
  }

  @Put("api/admin/associacao/:id")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("association")
  update(@Param("id") id: string, @Body() dto: UpsertAssociationPostDto) {
    return this.associacao.update(id, dto);
  }

  @Delete("api/admin/associacao/:id")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("association")
  remove(@Param("id") id: string) {
    return this.associacao.remove(id);
  }
}
