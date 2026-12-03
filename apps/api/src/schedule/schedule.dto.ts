import {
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

  @IsString()
  modality!: string;

  /** Catalogue modality. The text field is kept in sync with its name. */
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
