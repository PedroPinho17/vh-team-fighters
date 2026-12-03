import {
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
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
