import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from "@nestjs/common";
import { AdminGuard } from "../auth/auth.guard";
import { RequirePermission } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireModule } from "../modules/module.decorator";
import { ModuleFlagGuard } from "../modules/module-flag.guard";
import {
  CreateMenuCategoryDto,
  CreateMenuItemDto,
  ReorderMenuDto,
  SetMenuItemAvailabilityDto,
  UpdateMenuCategoryDto,
  UpdateMenuItemDto,
} from "./associacao-menu.dto";
import { AssociationMenuService } from "./associacao-menu.service";

const ADMIN = "api/admin/associacao/ementa";

/**
 * Digital menu of the association bar («association_menu» module). Registered before
 * AssociacaoController so `/api/admin/associacao/ementa` never reaches its `:id` route.
 */
@Controller()
export class AssociationMenuController {
  constructor(@Inject(AssociationMenuService) private readonly menu: AssociationMenuService) {}

  @Get("api/public/associacao/ementa")
  @UseGuards(ModuleFlagGuard)
  @RequireModule("association_menu")
  getPublic() {
    return this.menu.getPublic();
  }

  @Get(ADMIN)
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.associacao")
  @RequireModule("association_menu")
  list() {
    return this.menu.listAdmin();
  }

  @Post(`${ADMIN}/categorias`)
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.associacao")
  @RequireModule("association_menu")
  createCategory(@Body() dto: CreateMenuCategoryDto) {
    return this.menu.createCategory(dto);
  }

  @Patch(`${ADMIN}/categorias/reordenar`)
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.associacao")
  @RequireModule("association_menu")
  reorderCategories(@Body() dto: ReorderMenuDto) {
    return this.menu.reorderCategories(dto.ids);
  }

  @Put(`${ADMIN}/categorias/:id`)
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.associacao")
  @RequireModule("association_menu")
  updateCategory(@Param("id") id: string, @Body() dto: UpdateMenuCategoryDto) {
    return this.menu.updateCategory(id, dto);
  }

  @Delete(`${ADMIN}/categorias/:id`)
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.associacao")
  @RequireModule("association_menu")
  removeCategory(@Param("id") id: string) {
    return this.menu.removeCategory(id);
  }

  @Post(`${ADMIN}/pratos`)
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.associacao")
  @RequireModule("association_menu")
  createItem(@Body() dto: CreateMenuItemDto) {
    return this.menu.createItem(dto);
  }

  @Patch(`${ADMIN}/pratos/reordenar`)
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.associacao")
  @RequireModule("association_menu")
  reorderItems(@Body() dto: ReorderMenuDto) {
    return this.menu.reorderItems(dto.ids);
  }

  @Put(`${ADMIN}/pratos/:id`)
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.associacao")
  @RequireModule("association_menu")
  updateItem(@Param("id") id: string, @Body() dto: UpdateMenuItemDto) {
    return this.menu.updateItem(id, dto);
  }

  @Patch(`${ADMIN}/pratos/:id/disponibilidade`)
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.associacao")
  @RequireModule("association_menu")
  setAvailability(@Param("id") id: string, @Body() dto: SetMenuItemAvailabilityDto) {
    return this.menu.setAvailability(id, dto.available);
  }

  @Delete(`${ADMIN}/pratos/:id`)
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.associacao")
  @RequireModule("association_menu")
  removeItem(@Param("id") id: string) {
    return this.menu.removeItem(id);
  }
}
