import { Transform } from "class-transformer";
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from "class-validator";
import { USER_LIMITS } from "../users/users.dto";

const trim = Transform(({ value }) => (typeof value === "string" ? value.trim() : value));

export class ChangePasswordDto {
  @IsString()
  @MinLength(12)
  currentPassword!: string;

  @IsString()
  @MinLength(12)
  newPassword!: string;
}

/** PATCH /api/admin/me — only the session user; never a foreign id. */
export class UpdateProfileDto {
  @trim
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(USER_LIMITS.name)
  name?: string;

  /** Storage key under avatars/, or null to remove. */
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @IsNotEmpty()
  image?: string | null;
}

export class RenamePasskeyDto {
  @trim
  @IsString()
  @IsNotEmpty()
  @MaxLength(USER_LIMITS.name)
  name!: string;
}

export class PasskeyAddedDto {
  @IsString()
  @IsNotEmpty()
  id!: string;

  @trim
  @IsOptional()
  @IsString()
  @MaxLength(USER_LIMITS.name)
  name?: string;
}
