import { Transform } from "class-transformer";
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from "class-validator";
import { ScheduleExceptionKind } from "@vh/database";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATE_MESSAGE = "Data inválida (use AAAA-MM-DD).";
const TIME_RE = /^\d{2}:\d{2}$/;
const TIME_MESSAGE = "Hora inválida (use HH:MM).";

function trimString({ value }: { value: unknown }) {
  return typeof value === "string" ? value.trim() : value;
}

function emptyToNull({ value }: { value: unknown }) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value === "string") {
    const t = value.trim();
    return t.length ? t : null;
  }
  return value;
}

export class UpsertScheduleExceptionDto {
  @Transform(trimString)
  @IsString()
  @Matches(ISO_DATE_RE, { message: ISO_DATE_MESSAGE })
  startDate!: string;

  @IsOptional()
  @Transform(emptyToNull)
  @ValidateIf((_, v) => v != null)
  @IsString()
  @Matches(ISO_DATE_RE, { message: ISO_DATE_MESSAGE })
  endDate?: string | null;

  @IsEnum(ScheduleExceptionKind)
  kind!: ScheduleExceptionKind;

  @Transform(trimString)
  @IsString()
  @MaxLength(200)
  title!: string;

  @IsOptional()
  @Transform(emptyToNull)
  @ValidateIf((_, v) => v != null)
  @IsString()
  note?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @ValidateIf((_, v) => v != null)
  @IsString()
  @Matches(TIME_RE, { message: TIME_MESSAGE })
  specialStartTime?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @ValidateIf((_, v) => v != null)
  @IsString()
  @Matches(TIME_RE, { message: TIME_MESSAGE })
  specialEndTime?: string | null;

  @IsOptional()
  @IsBoolean()
  published?: boolean;
}

export class PublicScheduleExceptionsQueryDto {
  @IsString()
  @Matches(ISO_DATE_RE, { message: ISO_DATE_MESSAGE })
  from!: string;

  @IsString()
  @Matches(ISO_DATE_RE, { message: ISO_DATE_MESSAGE })
  to!: string;
}
