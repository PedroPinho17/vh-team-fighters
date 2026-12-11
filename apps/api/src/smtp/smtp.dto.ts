import { Transform, Type } from "class-transformer";
import {
  IsBoolean,
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from "class-validator";

function stripCrLf({ value }: { value: unknown }) {
  if (typeof value !== "string") return value;
  return value.replace(/[\r\n]+/g, " ").trim();
}

export class UpdateSmtpSettingsDto {
  @IsBoolean()
  enabled!: boolean;

  @IsOptional()
  @ValidateIf((_, v) => v != null && v !== "")
  @Transform(stripCrLf)
  @IsString()
  @MaxLength(255)
  host?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  port?: number | null;

  @IsBoolean()
  secure!: boolean;

  @IsOptional()
  @ValidateIf((_, v) => v != null && v !== "")
  @Transform(stripCrLf)
  @IsString()
  @MaxLength(255)
  username?: string | null;

  /**
   * New password. Omit / undefined / null keeps the stored one.
   * Empty string is treated as omit (keep). Use clearPassword to remove.
   */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  password?: string | null;

  /** When true, clears the stored encrypted password. */
  @IsOptional()
  @IsBoolean()
  clearPassword?: boolean;

  @IsOptional()
  @ValidateIf((_, v) => v != null && v !== "")
  @Transform(stripCrLf)
  @IsString()
  @MaxLength(120)
  fromName?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null && v !== "")
  @Transform(stripCrLf)
  @IsEmail()
  @MaxLength(255)
  fromAddress?: string | null;
}

/** Body for POST test email — optional unsaved draft (not persisted). */
export class SmtpTestEmailDto {
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @ValidateIf((_, v) => v != null && v !== "")
  @Transform(stripCrLf)
  @IsString()
  @MaxLength(255)
  host?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  port?: number | null;

  @IsOptional()
  @IsBoolean()
  secure?: boolean;

  @IsOptional()
  @ValidateIf((_, v) => v != null && v !== "")
  @Transform(stripCrLf)
  @IsString()
  @MaxLength(255)
  username?: string | null;

  /** Plain password from the form (not persisted). Empty → use stored. */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  password?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null && v !== "")
  @Transform(stripCrLf)
  @IsString()
  @MaxLength(120)
  fromName?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null && v !== "")
  @Transform(stripCrLf)
  @IsEmail()
  @MaxLength(255)
  fromAddress?: string | null;
}
