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
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.associacao")
  @RequireModule("association")
  list() {
    return this.associacao.listAdmin();
  }

  @Get("api/admin/associacao/:id")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.associacao")
  @RequireModule("association")
  getAdmin(@Param("id") id: string) {
    return this.associacao.getAdmin(id);
  }

  @Post("api/admin/associacao")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.associacao")
  @RequireModule("association")
  create(@Body() dto: UpsertAssociationPostDto) {
    return this.associacao.create(dto);
  }

  @Put("api/admin/associacao/:id")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.associacao")
  @RequireModule("association")
  update(@Param("id") id: string, @Body() dto: UpsertAssociationPostDto) {
    return this.associacao.update(id, dto);
  }

  @Delete("api/admin/associacao/:id")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.associacao")
  @RequireModule("association")
  remove(@Param("id") id: string) {
    return this.associacao.remove(id);
  }
}
