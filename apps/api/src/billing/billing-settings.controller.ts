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
import { UserRole } from "@vh/database";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { RequirePermission, RequireBackoffice } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import {
  PatchModalityPriceGroupDto,
  PatchPriceGroupDto,
  PutBillingSettingsDto,
  UpsertPriceGroupDto,
} from "./billing-settings.dto";
import { BillingSettingsService } from "./billing-settings.service";

const actorOf = (user: SessionUser) => ({ id: user.id, role: user.role });

@Controller()
@UseGuards(AdminGuard, PermissionGuard)
@RequirePermission("clube.pagamentos")
export class BillingSettingsController {
  constructor(
    @Inject(BillingSettingsService) private readonly billing: BillingSettingsService,
  ) {}

  @Get("api/admin/billing-settings")
  getSettings() {
    return this.billing.getSettings();
  }

  @Put("api/admin/billing-settings")
  putSettings(@Body() dto: PutBillingSettingsDto, @CurrentUser() user: SessionUser) {
    return this.billing.putSettings(dto, actorOf(user));
  }

  @Patch("api/admin/billing-settings/modalities/:modalityId/price-group")
  patchModalityPriceGroup(
    @Param("modalityId") modalityId: string,
    @Body() dto: PatchModalityPriceGroupDto,
    @CurrentUser() user: SessionUser,
  ) {
    return this.billing.patchModalityPriceGroup(modalityId, dto, actorOf(user));
  }

  @Get("api/admin/price-groups")
  listPriceGroups() {
    return this.billing.listPriceGroups();
  }

  @Post("api/admin/price-groups")
  createPriceGroup(@Body() dto: UpsertPriceGroupDto, @CurrentUser() user: SessionUser) {
    return this.billing.createPriceGroup(dto, actorOf(user));
  }

  @Patch("api/admin/price-groups/:id")
  patchPriceGroup(
    @Param("id") id: string,
    @Body() dto: PatchPriceGroupDto,
    @CurrentUser() user: SessionUser,
  ) {
    return this.billing.patchPriceGroup(id, dto, actorOf(user));
  }

  @Delete("api/admin/price-groups/:id")
  deletePriceGroup(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    return this.billing.deletePriceGroup(id, actorOf(user));
  }
}
