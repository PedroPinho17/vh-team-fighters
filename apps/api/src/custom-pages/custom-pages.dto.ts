import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from "class-validator";
import {
  CUSTOM_PAGE_BLOCK_LIMIT,
  CUSTOM_PAGE_STATUSES,
  type CustomPageStatus,
  type PageBlock,
} from "@vh/shared";

export class CreateCustomPageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  title!: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null && v !== "")
  @IsString()
  @MaxLength(120)
  slug?: string | null;

  @IsOptional()
  @IsIn([...CUSTOM_PAGE_STATUSES])
  status?: CustomPageStatus;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(5000)
  intro?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(160)
  seoTitle?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(320)
  seoDescription?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(CUSTOM_PAGE_BLOCK_LIMIT)
  blocks?: PageBlock[];
}

export class UpdateCustomPageDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  title?: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null && v !== "")
  @IsString()
  @MaxLength(120)
  slug?: string | null;

  @IsOptional()
  @IsIn([...CUSTOM_PAGE_STATUSES])
  status?: CustomPageStatus;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(5000)
  intro?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(160)
  seoTitle?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(320)
  seoDescription?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(CUSTOM_PAGE_BLOCK_LIMIT)
  blocks?: PageBlock[];
}
