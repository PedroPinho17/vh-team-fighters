import { Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  Matches,
  MinLength,
  ValidateIf,
  ValidateNested,
} from "class-validator";
import { IsSafeUrl } from "../common/validators";

export class UpsertHistoryMilestoneDto {
  @IsInt()
  @Min(1800)
  @Max(2100)
  year!: number;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  body!: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsSafeUrl({ allowMediaKey: true })
  imageKey?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

function emptyToNull({ value }: { value: unknown }) {
  if (value === "" || value === undefined) return null;
  return value;
}

/** Trims a text; blank becomes null (the site then uses its default copy). */
function trimToNull({ value }: { value: unknown }) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

/** Limits of the «Quem lidera o clube» texts (the admin counters use the same values). */
export const LEADERSHIP_LIMITS = {
  leadershipTitle: 120,
  leadershipIntro: 400,
  presidentName: 80,
  presidentRoleLabel: 80,
  presidentQuote: 280,
  founderBlurb: 200,
} as const;

/** A president photo key from the people upload flow: `people/<file>`. */
export const PRESIDENT_PHOTO_KEY_PATTERN = /^people\/(?!.*\.\.)[A-Za-z0-9._-]+$/;

export const PRESIDENT_PHOTO_INVALID =
  "Foto do presidente inválida — carrega a imagem neste formulário.";

export class UpdateHistoryMetaDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  intro?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(20000)
  bodyMarkdown?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  seoTitle?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  seoDescription?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsInt()
  @Min(1800)
  @Max(2100)
  foundedYear?: number | null;

  /** Linked coach Person id, or null to clear. Free-text founderName is no longer accepted. */
  @IsOptional()
  @Transform(emptyToNull)
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  founderPersonId?: string | null;

  /** «Quem lidera o clube»: show the section on /historia. */
  @IsOptional()
  @IsBoolean()
  leadershipEnabled?: boolean;

  @IsOptional()
  @Transform(trimToNull)
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(LEADERSHIP_LIMITS.leadershipTitle)
  leadershipTitle?: string | null;

  @IsOptional()
  @Transform(trimToNull)
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(LEADERSHIP_LIMITS.leadershipIntro)
  leadershipIntro?: string | null;

  @IsOptional()
  @Transform(trimToNull)
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(LEADERSHIP_LIMITS.presidentName)
  presidentName?: string | null;

  @IsOptional()
  @Transform(trimToNull)
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(LEADERSHIP_LIMITS.presidentRoleLabel)
  presidentRoleLabel?: string | null;

  @IsOptional()
  @Transform(trimToNull)
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(LEADERSHIP_LIMITS.presidentQuote)
  presidentQuote?: string | null;

  /** Photo from the people upload flow (public bucket, 4:5 crop), or null to remove it. */
  @IsOptional()
  @Transform(trimToNull)
  @ValidateIf((_, v) => v != null)
  @IsString()
  @Matches(PRESIDENT_PHOTO_KEY_PATTERN, { message: PRESIDENT_PHOTO_INVALID })
  presidentPhotoKey?: string | null;

  @IsOptional()
  @IsBoolean()
  leadershipShowFounder?: boolean;

  @IsOptional()
  @Transform(trimToNull)
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(LEADERSHIP_LIMITS.founderBlurb)
  founderBlurb?: string | null;
}

export class ReorderHistoryDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ArrayUnique((item: ReorderHistoryItemDto) => item.id)
  @ValidateNested({ each: true })
  @Type(() => ReorderHistoryItemDto)
  items!: ReorderHistoryItemDto[];
}

export class ReorderHistoryItemDto {
  @IsString()
  @MinLength(1)
  id!: string;

  @IsInt()
  @Min(0)
  sortOrder!: number;
}
