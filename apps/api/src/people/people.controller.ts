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
  Query,
  Res,
  StreamableFile,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { PersonRole } from "@vh/database";
import { PeopleService } from "./people.service";
import {
  ConfirmPersonCvDto,
  ReorderPersonItemsDto,
  SetPersonHomeFeaturedDto,
  UpsertPersonCredentialDto,
  UpsertPersonDto,
  UpsertPersonMilestoneDto,
} from "./people.dto";
import { RequirePermission } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import { AdminGuard } from "../auth/auth.guard";

@Controller()
export class PeopleController {
  constructor(@Inject(PeopleService) private readonly peopleService: PeopleService) {}

  @Get("api/public/people")
  listPublic(@Query("role") role?: PersonRole, @Query("modality") modality?: string) {
    return this.peopleService.listPublic(role, modality);
  }

  @Get("api/public/people/:id/cv")
  async downloadPublicCv(
    @Param("id") id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const file = await this.peopleService.getPublicCv(id);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${file.filename}"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, max-age=60");
    return new StreamableFile(file.buffer);
  }

  @Get("api/admin/people")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.people")
  listAdmin() {
    return this.peopleService.listAdmin();
  }

  @Get("api/admin/people/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.people")
  get(@Param("id") id: string) {
    return this.peopleService.get(id);
  }

  @Post("api/admin/people")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.people")
  create(@Body() dto: UpsertPersonDto) {
    return this.peopleService.create(dto);
  }

  @Put("api/admin/people/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.people")
  update(@Param("id") id: string, @Body() dto: UpsertPersonDto) {
    return this.peopleService.update(id, dto);
  }

  /** «Mostrar na página inicial» toggle (max 3 per role → 409 with a pt-PT message). */
  @Patch("api/admin/people/:id/home")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.people")
  setHomeFeatured(@Param("id") id: string, @Body() dto: SetPersonHomeFeaturedDto) {
    return this.peopleService.setHomeFeatured(id, dto);
  }

  @Delete("api/admin/people/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.people")
  remove(@Param("id") id: string) {
    return this.peopleService.remove(id);
  }

  // ---------------------------------------------------------------- milestones

  @Get("api/admin/people/:personId/milestones")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.people")
  listMilestones(@Param("personId") personId: string) {
    return this.peopleService.listMilestones(personId);
  }

  @Post("api/admin/people/:personId/milestones")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.people")
  createMilestone(
    @Param("personId") personId: string,
    @Body() dto: UpsertPersonMilestoneDto,
  ) {
    return this.peopleService.createMilestone(personId, dto);
  }

  @Put("api/admin/people/:personId/milestones/reorder")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.people")
  reorderMilestones(
    @Param("personId") personId: string,
    @Body() dto: ReorderPersonItemsDto,
  ) {
    return this.peopleService.reorderMilestones(personId, dto);
  }

  @Put("api/admin/people/:personId/milestones/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.people")
  updateMilestone(
    @Param("personId") personId: string,
    @Param("id") id: string,
    @Body() dto: UpsertPersonMilestoneDto,
  ) {
    return this.peopleService.updateMilestone(personId, id, dto);
  }

  @Delete("api/admin/people/:personId/milestones/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.people")
  removeMilestone(@Param("personId") personId: string, @Param("id") id: string) {
    return this.peopleService.removeMilestone(personId, id);
  }

  // ---------------------------------------------------------------- credentials

  @Post("api/admin/people/:personId/credentials")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.people")
  createCredential(
    @Param("personId") personId: string,
    @Body() dto: UpsertPersonCredentialDto,
  ) {
    return this.peopleService.createCredential(personId, dto);
  }

  @Put("api/admin/people/:personId/credentials/reorder")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.people")
  reorderCredentials(
    @Param("personId") personId: string,
    @Body() dto: ReorderPersonItemsDto,
  ) {
    return this.peopleService.reorderCredentials(personId, dto);
  }

  @Put("api/admin/people/:personId/credentials/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.people")
  updateCredential(
    @Param("personId") personId: string,
    @Param("id") id: string,
    @Body() dto: UpsertPersonCredentialDto,
  ) {
    return this.peopleService.updateCredential(personId, id, dto);
  }

  @Delete("api/admin/people/:personId/credentials/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.people")
  removeCredential(@Param("personId") personId: string, @Param("id") id: string) {
    return this.peopleService.removeCredential(personId, id);
  }

  // ---------------------------------------------------------------- CV

  @Post("api/admin/people/:personId/cv/confirm")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.people")
  confirmCv(@Param("personId") personId: string, @Body() dto: ConfirmPersonCvDto) {
    return this.peopleService.confirmCv(personId, dto);
  }

  @Delete("api/admin/people/:personId/cv")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.people")
  removeCv(@Param("personId") personId: string) {
    return this.peopleService.removeCv(personId);
  }
}
