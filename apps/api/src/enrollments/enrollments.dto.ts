import {
  Equals,
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from "class-validator";
import { IsOptionalPhone } from "../common/validators";

export class CreateEnrollmentDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  @IsOptionalPhone()
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  message?: string;

  /** Consentimento RGPD — obrigatório. */
  @IsBoolean()
  @Equals(true, { message: "É necessário aceitar a política de privacidade." })
  privacyConsent!: boolean;

  /** Honeypot — must stay empty. Not persisted. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  website?: string;
}

/** Admin-created enrollment: same rules as the public DTO, minus the honeypot. */
export class AdminCreateEnrollmentDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  @IsOptionalPhone()
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  message?: string;

  /** Consentimento RGPD — obrigatório. */
  @IsBoolean()
  @Equals(true, { message: "É necessário confirmar o consentimento de privacidade." })
  privacyConsent!: boolean;
}

/** Contact-field edit. `message` doubles as notes. Status is changed elsewhere. */
export class AdminUpdateEnrollmentDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  @IsOptionalPhone()
  phone?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  message?: string | null;
}

export class UpdateEnrollmentStatusDto {
  @IsIn(["NEW", "SENT", "FAILED", "HANDLED"])
  status!: "NEW" | "SENT" | "FAILED" | "HANDLED";
}
