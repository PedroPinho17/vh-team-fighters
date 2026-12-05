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
import { AdminGuard } from "../auth/auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import {
  PatchModalityPriceGroupDto,
  PatchPriceGroupDto,
  PutBillingSettingsDto,
  UpsertPriceGroupDto,
} from "./billing-settings.dto";
import { BillingSettingsService } from "./billing-settings.service";

@Controller()
@UseGuards(AdminGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
export class BillingSettingsController {
  constructor(
    @Inject(BillingSettingsService) private readonly billing: BillingSettingsService,
  ) {}

  @Get("api/admin/billing-settings")
  getSettings() {
    return this.billing.getSettings();
  }

  @Put("api/admin/billing-settings")
  putSettings(@Body() dto: PutBillingSettingsDto) {
    return this.billing.putSettings(dto);
  }

  @Patch("api/admin/billing-settings/modalities/:modalityId/price-group")
  patchModalityPriceGroup(
    @Param("modalityId") modalityId: string,
    @Body() dto: PatchModalityPriceGroupDto,
  ) {
    return this.billing.patchModalityPriceGroup(modalityId, dto);
  }

  @Get("api/admin/price-groups")
  listPriceGroups() {
    return this.billing.listPriceGroups();
  }

  @Post("api/admin/price-groups")
  createPriceGroup(@Body() dto: UpsertPriceGroupDto) {
    return this.billing.createPriceGroup(dto);
  }

  @Patch("api/admin/price-groups/:id")
  patchPriceGroup(@Param("id") id: string, @Body() dto: PatchPriceGroupDto) {
    return this.billing.patchPriceGroup(id, dto);
  }

  @Delete("api/admin/price-groups/:id")
  deletePriceGroup(@Param("id") id: string) {
    return this.billing.deletePriceGroup(id);
  }
}