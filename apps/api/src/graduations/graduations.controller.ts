import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from "@nestjs/common";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { RequirePermission } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import {
  CreateRankDto,
  CreateSessionDto,
  NotifySessionDto,
  RankPresetDto,
  RecordSessionResultsDto,
  ReorderRanksDto,
  UpdateRankDto,
  UpdateSessionDto,
  UpsertMemberGraduationDto,
} from "./graduations.dto";
import { GraduationsService } from "./graduations.service";

@Controller("api/admin/graduations")
@UseGuards(AdminGuard, PermissionGuard)
@RequirePermission("clube.graduacoes")
export class GraduationsAdminController {
  constructor(@Inject(GraduationsService) private readonly graduations: GraduationsService) {}

  @Get("ranks")
  listRanks(@Query("modalityId") modalityId?: string) {
    return this.graduations.listRanks(modalityId);
  }

  @Post("ranks")
  createRank(@Body() dto: CreateRankDto, @CurrentUser() user: SessionUser) {
    return this.graduations.createRank(dto, user);
  }

  @Post("ranks/preset")
  applyPreset(@Body() dto: RankPresetDto, @CurrentUser() user: SessionUser) {
    return this.graduations.applyPreset(dto.modalityId, user);
  }

  @Patch("ranks/:id")
  updateRank(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateRankDto,
    @CurrentUser() user: SessionUser,
  ) {
    return this.graduations.updateRank(id, dto, user);
  }

  @Put("ranks/reorder")
  reorderRanks(@Body() dto: ReorderRanksDto, @CurrentUser() user: SessionUser) {
    return this.graduations.reorderRanks(dto, user);
  }

  @Delete("ranks/:id")
  deleteRank(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: SessionUser) {
    return this.graduations.deleteRank(id, user);
  }

  @Get("members")
  listMembers(
    @Query("modalityId") modalityId: string,
    @Query("search") search?: string,
    @Query("rankId") rankId?: string,
  ) {
    return this.graduations.listMembers(modalityId, search, rankId);
  }

  @Put("members/:memberId")
  upsertMember(
    // Member ids are CUID2 (BaseIdEntity), not UUIDs — ParseUUIDPipe rejected every save.
    @Param("memberId") memberId: string,
    @Body() dto: UpsertMemberGraduationDto,
    @CurrentUser() user: SessionUser,
  ) {
    return this.graduations.upsertMemberGraduation(memberId, dto, user);
  }

  @Get("members/:memberId/history")
  memberHistory(
    @Param("memberId") memberId: string,
    @Query("modalityId") modalityId: string,
  ) {
    return this.graduations.memberHistory(memberId, modalityId);
  }

  @Get("sessions")
  listSessions(@Query("modalityId") modalityId?: string) {
    return this.graduations.listSessions(modalityId);
  }

  @Get("sessions/:id")
  getSession(@Param("id", ParseUUIDPipe) id: string) {
    return this.graduations.getSession(id);
  }

  @Post("sessions")
  createSession(@Body() dto: CreateSessionDto, @CurrentUser() user: SessionUser) {
    return this.graduations.createSession(dto, user);
  }

  @Patch("sessions/:id")
  updateSession(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateSessionDto,
    @CurrentUser() user: SessionUser,
  ) {
    return this.graduations.updateSession(id, dto, user);
  }

  @Delete("sessions/:id")
  deleteSession(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: SessionUser) {
    return this.graduations.deleteSession(id, user);
  }

  @Post("sessions/:id/notify")
  notifySession(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: NotifySessionDto,
    @CurrentUser() user: SessionUser,
  ) {
    return this.graduations.notifySession(id, dto, user);
  }

  @Post("sessions/:id/results")
  recordResults(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: RecordSessionResultsDto,
    @CurrentUser() user: SessionUser,
  ) {
    return this.graduations.recordResults(id, dto, user);
  }
}

@Controller("api/public/graduations")
export class GraduationsPublicController {
  constructor(@Inject(GraduationsService) private readonly graduations: GraduationsService) {}

  @Get()
  listPublic() {
    return this.graduations.listPublic();
  }
}
