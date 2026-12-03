import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from "class-validator";
import { BillingCycle, PlanKind } from "@vh/database";

/** Plan.name is VARCHAR(120). */
export const PLAN_NAME_MAX = 120;
/** 100 000,00 € per period: far above any real plan, well inside INTEGER. */
export const PLAN_AMOUNT_CENTS_MAX = 10_000_000;
export const PLAN_SORT_ORDER_MAX = 100_000;

export class UpsertPlanDto {
  @IsString()
  @MaxLength(PLAN_NAME_MAX)
  name!: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @IsEnum(PlanKind)
  kind!: PlanKind;

  @IsEnum(BillingCycle)
  billingCycle!: BillingCycle;

  @IsInt()
  @Min(0)
  @Max(PLAN_AMOUNT_CENTS_MAX)
  amountCents!: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(28)
  dueDay?: number;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(PLAN_SORT_ORDER_MAX)
  sortOrder?: number;
}

export class PatchPlanDto {
  @IsOptional()
  @IsString()
  @MaxLength(PLAN_NAME_MAX)
  name?: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @IsOptional()
  @IsEnum(BillingCycle)
  billingCycle?: BillingCycle;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(PLAN_AMOUNT_CENTS_MAX)
  amountCents?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(28)
  dueDay?: number;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(PLAN_SORT_ORDER_MAX)
  sortOrder?: number;
}
