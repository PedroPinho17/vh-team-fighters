import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from "class-validator";
import { IsSafeUrl, PG_INT_MAX, URL_MAX_LENGTH } from "../common/validators";

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Highest price accepted for one dish (9 999,99 €): catches a missing decimal comma. */
export const MENU_PRICE_MAX_CENTS = 999_999;

export class CreateMenuCategoryDto {
  @IsString()
  @IsNotEmpty({ message: "Indica o nome da categoria." })
  @MaxLength(80)
  name!: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(160)
  subtitle?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  @Matches(SLUG_PATTERN, { message: "Endereço inválido: usa letras minúsculas, números e hífenes." })
  slug?: string;

  @IsOptional()
  @IsBoolean()
  compact?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(PG_INT_MAX)
  sortOrder?: number;
}

export class UpdateMenuCategoryDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: "Indica o nome da categoria." })
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(160)
  subtitle?: string | null;

  @IsOptional()
  @IsBoolean()
  compact?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(PG_INT_MAX)
  sortOrder?: number;
}

export class CreateMenuItemDto {
  @IsString()
  @IsNotEmpty({ message: "Indica o nome do prato." })
  @MaxLength(140)
  name!: string;

  @IsString()
  @IsNotEmpty({ message: "Escolhe a categoria." })
  @MaxLength(64)
  categoryId!: string;

  @IsInt({ message: "Preço inválido." })
  @Min(0, { message: "O preço não pode ser negativo." })
  @Max(MENU_PRICE_MAX_CENTS, { message: "Preço demasiado alto." })
  priceCents!: number;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null && v !== "")
  @IsSafeUrl({ allowRelative: true, allowMediaKey: true })
  @MaxLength(URL_MAX_LENGTH)
  imageUrl?: string | null;

  @IsOptional()
  @IsBoolean()
  available?: boolean;

  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(PG_INT_MAX)
  sortOrder?: number;
}

export class UpdateMenuItemDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: "Indica o nome do prato." })
  @MaxLength(140)
  name?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: "Escolhe a categoria." })
  @MaxLength(64)
  categoryId?: string;

  @IsOptional()
  @IsInt({ message: "Preço inválido." })
  @Min(0, { message: "O preço não pode ser negativo." })
  @Max(MENU_PRICE_MAX_CENTS, { message: "Preço demasiado alto." })
  priceCents?: number;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null && v !== "")
  @IsSafeUrl({ allowRelative: true, allowMediaKey: true })
  @MaxLength(URL_MAX_LENGTH)
  imageUrl?: string | null;

  @IsOptional()
  @IsBoolean()
  available?: boolean;

  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(PG_INT_MAX)
  sortOrder?: number;
}

export class SetMenuItemAvailabilityDto {
  @IsBoolean()
  available!: boolean;
}

/** New order of the given ids (first = top). Used for dishes and for categories. */
export class ReorderMenuDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  ids!: string[];
}
