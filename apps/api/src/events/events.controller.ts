import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from "@nestjs/common";
import { EventsService, PUBLIC_EVENTS_LIMIT_MAX, type PublicEventsQuery } from "./events.service";
import { UpsertEventDto } from "./events.dto";
import { RequirePermission } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import { AdminGuard } from "../auth/auth.guard";
import { RequireModule } from "../modules/module.decorator";
import { ModuleFlagGuard } from "../modules/module-flag.guard";

/** `?upcoming=1&limit=3` (homepage). Unknown or out-of-range values are ignored. */
export function parsePublicEventsQuery(upcoming?: string, limit?: string): PublicEventsQuery {
  const query: PublicEventsQuery = {};
  if (upcoming === "1" || upcoming === "true") query.upcoming = true;
  if (limit != null && /^\d{1,2}$/.test(limit)) {
    const n = Number(limit);
    if (n >= 1 && n <= PUBLIC_EVENTS_LIMIT_MAX) query.limit = n;
  }
  return query;
}

@Controller()
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Get("api/public/events")
  @UseGuards(ModuleFlagGuard)
  @RequireModule("events")
  listPublic(@Query("upcoming") upcoming?: string, @Query("limit") limit?: string) {
    return this.eventsService.listPublic(parsePublicEventsQuery(upcoming, limit));
  }

  @Get("api/public/events/:id")
  @UseGuards(ModuleFlagGuard)
  @RequireModule("events")
  getPublic(@Param("id") id: string) {
    return this.eventsService.getPublic(id);
  }

  @Get("api/admin/events")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.events")
  @RequireModule("events")
  listAdmin() {
    return this.eventsService.listAdmin();
  }

  @Get("api/admin/events/:id")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.events")
  @RequireModule("events")
  getAdmin(@Param("id") id: string) {
    return this.eventsService.getAdmin(id);
  }

  @Post("api/admin/events")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.events")
  @RequireModule("events")
  create(@Body() dto: UpsertEventDto) {
    return this.eventsService.create(dto);
  }

  @Put("api/admin/events/:id")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.events")
  @RequireModule("events")
  update(@Param("id") id: string, @Body() dto: UpsertEventDto) {
    return this.eventsService.update(id, dto);
  }

  @Delete("api/admin/events/:id")
  @UseGuards(AdminGuard, PermissionGuard, ModuleFlagGuard)
  @RequirePermission("site.events")
  @RequireModule("events")
  remove(@Param("id") id: string) {
    return this.eventsService.remove(id);
  }
}
