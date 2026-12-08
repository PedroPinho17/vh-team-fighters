import { Transform } from "class-transformer";
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from "class-validator";

const trim = ({ value }: { value: unknown }) =>
  typeof value === "string" ? value.trim() : value;

export class PutBillingSettingsDto {
  @IsInt()
  @Min(0)
  @Max(2147483647)
  registrationFeeCents!: number;

  @IsBoolean()
  chargeRegistrationOnReactivate!: boolean;

  @IsBoolean()
  prorateFirstMonth!: boolean;

  /** «Nome do grupo do WhatsApp» (display only). Omitted = unchanged; empty = cleared. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120, { message: "O nome do grupo tem no máximo 120 caracteres." })
  whatsappGroupName?: string | null;
}

export class UpsertPriceGroupDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @IsInt()
  @Min(0)
  @Max(2147483647)
  monthlyPriceCents!: number;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  addOnPriceCents?: number | null;

  @IsOptional()
  @IsInt()
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsBoolean()
  amountPendingConfirmation?: boolean;
}

export class PatchPriceGroupDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2147483647)
  monthlyPriceCents?: number;

  @IsOptional()
  @ValidateIf((_, v) => v !== undefined)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  addOnPriceCents?: number | null;

  @IsOptional()
  @IsInt()
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsBoolean()
  amountPendingConfirmation?: boolean;
}

export class PatchModalityPriceGroupDto {
  @ValidateIf((_, v) => v !== null)
  @IsOptional()
  @IsString()
  @MaxLength(64)
  priceGroupId?: string | null;
}