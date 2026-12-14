import { Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateBy,
  ValidateIf,
  ValidateNested,
  type ValidationOptions,
} from "class-validator";
import { PersonRole } from "@vh/database";

/** Inclusive upper bound for career years (current calendar year + 1). */
export function maxCareerYear(now = new Date()): number {
  return now.getFullYear() + 1;
}

/** Year between 1950 and current year + 1 (evaluated at validation time). */
export function IsCareerYear(validationOptions?: ValidationOptions) {
  return ValidateBy(
    {
      name: "isCareerYear",
      validator: {
        validate: (value: unknown) =>
          typeof value === "number" &&
          Number.isInteger(value) &&
          value >= 1950 &&
          value <= maxCareerYear(),
        defaultMessage: () => `O ano tem de estar entre 1950 e ${maxCareerYear()}.`,
      },
    },
    validationOptions,
  );
}

const trimString = ({ value }: { value: unknown }) =>
  typeof value === "string" ? value.trim() : value;

export class UpsertPersonDto {
  @IsEnum(PersonRole)
  role!: PersonRole;

  @IsString()
  name!: string;

  @IsString()
  bio!: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  photoKey?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsNumber()
  weightKg?: number | null;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  titles?: string[];

  @IsOptional()
  @IsNumber()
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  published?: boolean;

  /** «Autorização para publicação» (RGPD): required when `published` is true. */
  @IsOptional()
  @IsBoolean()
  publicationConsent?: boolean;

  /** Who gave the consent; defaults to the person (`name`) when granted. Date is set by the server. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  publicationConsentBy?: string | null;

  /** `SELF` (the person) or `GUARDIAN` (encarregado de educação, for a minor). */
  @IsOptional()
  @IsIn(["SELF", "GUARDIAN"])
  publicationConsentRole?: "SELF" | "GUARDIAN" | null;

  /** «Mostrar na página inicial» — no cap: the homepage carousel shows every marked person. */
  @IsOptional()
  @IsBoolean()
  featuredOnHome?: boolean;

  /** All modalities for this profile (unique ids). Omit on PUT to leave links unchanged. */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  modalityIds?: string[];

  /** Principal modality; must be one of `modalityIds` when several are selected. Prefer this over `modalityId`. */
  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(64)
  primaryModalityId?: string | null;

  /**
   * Back-compat alias for the principal modality. If only this is sent (no `modalityIds`),
   * it is treated as a single-modality selection.
   */
  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(64)
  modalityId?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(80)
  yearsExperience?: number | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  rank?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @Type(() => Number)
  @IsInt()
  @IsCareerYear()
  foundedYear?: number | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @Type(() => Number)
  @IsInt()
  @IsCareerYear()
  championsSinceYear?: number | null;
}

/** Quick toggle from the backoffice list. */
export class SetPersonHomeFeaturedDto {
  @IsBoolean()
  featuredOnHome!: boolean;
}

export class UpsertPersonMilestoneDto {
  @Type(() => Number)
  @IsInt()
  @IsCareerYear()
  year!: number;

  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title!: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @Transform(trimString)
  @IsString()
  @MaxLength(2000)
  detail?: string | null;

  @IsOptional()
  @IsBoolean()
  highlight?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class UpsertPersonCredentialDto {
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title!: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @Transform(trimString)
  @IsString()
  @MaxLength(200)
  issuer?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @Type(() => Number)
  @IsInt()
  @IsCareerYear()
  year?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class ReorderPersonItemDto {
  @IsString()
  @MinLength(1)
  id!: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder!: number;
}

export class ReorderPersonItemsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ArrayUnique((item: ReorderPersonItemDto) => item.id)
  @ValidateNested({ each: true })
  @Type(() => ReorderPersonItemDto)
  items!: ReorderPersonItemDto[];
}

export class ConfirmPersonCvDto {
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  key!: string;
}
