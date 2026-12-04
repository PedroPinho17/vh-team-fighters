import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  UseGuards,
} from "@nestjs/common";
import { EventsService } from "./events.service";
import { UpsertEventDto } from "./events.dto";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { UserRole } from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { RequireModule } from "../modules/module.decorator";
import { ModuleFlagGuard } from "../modules/module-flag.guard";

@Controller()
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Get("api/public/events")
  @UseGuards(ModuleFlagGuard)
  @RequireModule("events")
  listPublic() {
    return this.eventsService.listPublic();
  }

  @Get("api/public/events/:id")
  @UseGuards(ModuleFlagGuard)
  @RequireModule("events")
  getPublic(@Param("id") id: string) {
    return this.eventsService.getPublic(id);
  }

  @Get("api/admin/events")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("events")
  listAdmin() {
    return this.eventsService.listAdmin();
  }

  @Get("api/admin/events/:id")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("events")
  getAdmin(@Param("id") id: string) {
    return this.eventsService.getAdmin(id);
  }

  @Post("api/admin/events")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("events")
  create(@Body() dto: UpsertEventDto) {
    return this.eventsService.create(dto);
  }

  @Put("api/admin/events/:id")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("events")
  update(@Param("id") id: string, @Body() dto: UpsertEventDto) {
    return this.eventsService.update(id, dto);
  }

  @Delete("api/admin/events/:id")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("events")
  remove(@Param("id") id: string) {
    return this.eventsService.remove(id);
  }
}
