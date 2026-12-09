import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from "class-validator";
import { WeekDay } from "@vh/database";

export class UpsertSlotDto {
  @IsEnum(WeekDay)
  day!: WeekDay;

  @IsString()
  startTime!: string;

  @IsString()
  endTime!: string;

  /**
   * Free-text label when `modalityIds` is empty (e.g. «Treino livre»).
   * When modalities are selected, the API overwrites this with the catalogue names.
   */
  @IsOptional()
  @IsString()
  modality?: string;

  /** Catalogue modalities for this slot (0 = free-text only). */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  modalityIds?: string[];

  /** Back-compat single FK; treated as a one-id `modalityIds` when the array is omitted. */
  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(64)
  modalityId?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  level?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  note?: string | null;

  @IsOptional()
  @IsNumber()
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  published?: boolean;
}

/** Create one slot per weekday in a single transaction. */
export class BulkCreateSlotsDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsEnum(WeekDay, { each: true })
  days!: WeekDay[];

  @IsString()
  startTime!: string;

  @IsString()
  endTime!: string;

  @IsOptional()
  @IsString()
  modality?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  modalityIds?: string[];

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(64)
  modalityId?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  level?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  note?: string | null;

  @IsOptional()
  @IsNumber()
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  published?: boolean;
}
