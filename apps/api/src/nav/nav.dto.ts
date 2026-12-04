import { Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDefined,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from "class-validator";
import { IsSafeUrl, PG_INT_MAX, URL_MAX_LENGTH } from "../common/validators";

export const NAV_LIMITS = { key: 64, label: 120, reorderItems: 500 } as const;

const trim = Transform(({ value }) => (typeof value === "string" ? value.trim() : value));
/** Trims text; an empty string becomes null (parent-only items have no link). */
const emptyToNull = Transform(({ value }) => {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
});

const KEY_PATTERN = /^[a-z0-9][a-z0-9_-]*$/;
const KEY_MESSAGE = "A chave só pode ter minúsculas, números, «-» e «_».";

export class CreateNavItemDto {
  @trim
  @IsString()
  @MinLength(1)
  @MaxLength(NAV_LIMITS.key)
  @Matches(KEY_PATTERN, { message: KEY_MESSAGE })
  key!: string;

  @trim
  @IsString()
  @IsNotEmpty({ message: "O nome do item é obrigatório." })
  @MaxLength(NAV_LIMITS.label)
  label!: string;

  /** Empty / null: parent-only item. Otherwise a site path ("/x") or an http(s) URL. */
  @emptyToNull
  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsSafeUrl({ allowRelative: true })
  @MaxLength(URL_MAX_LENGTH)
  href?: string | null;

  @emptyToNull
  @IsOptional()
  @IsString()
  @MaxLength(128)
  parentId?: string | null;

  /** Omitted: appended after the last sibling. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(PG_INT_MAX)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  visible?: boolean;

  @IsOptional()
  @IsBoolean()
  openInNewTab?: boolean;
}

/** Every field is optional; `parentId: null` moves the item to the top level. */
export class UpdateNavItemDto {
  @trim
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(NAV_LIMITS.key)
  @Matches(KEY_PATTERN, { message: KEY_MESSAGE })
  key?: string;

  @trim
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: "O nome do item é obrigatório." })
  @MaxLength(NAV_LIMITS.label)
  label?: string;

  @emptyToNull
  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsSafeUrl({ allowRelative: true })
  @MaxLength(URL_MAX_LENGTH)
  href?: string | null;

  @emptyToNull
  @IsOptional()
  @IsString()
  @MaxLength(128)
  parentId?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(PG_INT_MAX)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  visible?: boolean;

  @IsOptional()
  @IsBoolean()
  openInNewTab?: boolean;
}

export class ReorderNavItemDto {
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  id!: string;

  @emptyToNull
  @IsDefined()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(128)
  parentId!: string | null;

  @IsInt()
  @Min(0)
  @Max(PG_INT_MAX)
  sortOrder!: number;
}

export class ReorderNavDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(NAV_LIMITS.reorderItems)
  @ArrayUnique((item: ReorderNavItemDto) => item.id)
  @ValidateNested({ each: true })
  @Type(() => ReorderNavItemDto)
  items!: ReorderNavItemDto[];
}
