import { Body, Controller, ForbiddenException, Get, Inject, Param, Put, UseGuards } from "@nestjs/common";
import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsBoolean, IsOptional, IsString, MaxLength, ValidateNested } from "class-validator";
import { ASSISTANT_SCOPES } from "@vh/database";
import { isSuperAdmin } from "@vh/shared";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermission } from "../auth/require-permission.decorator";
import { ModulesService } from "../modules/modules.service";
import { buildAssistantAccessMap } from "../assistant-sql/access-map";
import type { AllowlistRow, AllowlistScope } from "../assistant-sql/sql-allowlist";
import { AssistantSqlAllowlistService } from "../assistant-sql/sql-allowlist.service";

export const ACCESS_EDIT_FORBIDDEN = "Só o Super administrador pode alterar os acessos do assistente.";

class AccessViewDto {
  @IsString()
  @MaxLength(64)
  name!: string;

  @IsBoolean()
  enabled!: boolean;

  @IsArray()
  @ArrayMaxSize(64)
  @IsString({ each: true })
  columns!: string[];
}

export class SaveAssistantAccessDto {
  @IsArray()
  @ArrayMaxSize(64)
  @ValidateNested({ each: true })
  @Type(() => AccessViewDto)
  views!: AccessViewDto[];

  @IsOptional()
  @IsBoolean()
  confirmSensitive?: boolean;
}

/**
 * «Acessos do assistente»: what each assistant may read. Everyone with the assistant area
 * sees it; only SUPER_ADMIN changes it, always inside the ceiling defined in code.
 */
@Controller("api/admin/assistant/access")
@UseGuards(AdminGuard, PermissionGuard)
@RequirePermission("clube.assistente")
export class AssistantAccessController {
  constructor(
    @Inject(ModulesService) private readonly modules: ModulesService,
    @Inject(AssistantSqlAllowlistService) private readonly allowlist: AssistantSqlAllowlistService,
  ) {}

  @Get()
  async map(@CurrentUser() user: SessionUser) {
    const entries = await Promise.all(
      ASSISTANT_SCOPES.map(async (scope) => [scope, await this.allowlist.rows(scope)] as const),
    );
    const rows = Object.fromEntries(entries) as Record<AllowlistScope, AllowlistRow[]>;
    return buildAssistantAccessMap(rows, await this.modules.listPublicEnabledMap(), user.role);
  }

  @Put(":scope")
  async save(@Param("scope") scope: string, @Body() dto: SaveAssistantAccessDto, @CurrentUser() user: SessionUser) {
    if (!isSuperAdmin(user.role)) throw new ForbiddenException(ACCESS_EDIT_FORBIDDEN);
    await this.allowlist.save(
      scope,
      dto.views,
      { id: user.id, role: user.role ?? "NONE" },
      dto.confirmSensitive === true,
    );
    return this.map(user);
  }
}
