import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from "@nestjs/common";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermission } from "../auth/require-permission.decorator";
import {
  PublicScheduleExceptionsQueryDto,
  UpsertScheduleExceptionDto,
} from "./schedule-exception.dto";
import { ScheduleExceptionService } from "./schedule-exception.service";

@Controller()
export class ScheduleExceptionController {
  constructor(
    @Inject(ScheduleExceptionService)
    private readonly exceptions: ScheduleExceptionService,
  ) {}

  @Get("api/public/schedule-exceptions")
  listPublic(@Query() query: PublicScheduleExceptionsQueryDto) {
    return this.exceptions.listPublic(query.from, query.to);
  }

  @Get("api/admin/schedule-exceptions")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.horarios")
  listAdmin() {
    return this.exceptions.listAdmin();
  }

  @Post("api/admin/schedule-exceptions")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.horarios")
  create(@Body() dto: UpsertScheduleExceptionDto, @CurrentUser() user: SessionUser) {
    return this.exceptions.create(dto, user);
  }

  @Put("api/admin/schedule-exceptions/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.horarios")
  update(
    @Param("id") id: string,
    @Body() dto: UpsertScheduleExceptionDto,
    @CurrentUser() user: SessionUser,
  ) {
    return this.exceptions.update(id, dto, user);
  }

  @Delete("api/admin/schedule-exceptions/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.horarios")
  remove(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    return this.exceptions.remove(id, user);
  }
}
