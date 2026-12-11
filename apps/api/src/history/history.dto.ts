import { Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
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
