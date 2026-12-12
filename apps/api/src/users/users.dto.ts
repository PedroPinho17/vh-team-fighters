import { Transform } from "class-transformer";
import { IsBoolean, IsEmail, IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from "class-validator";
import { UserRole, type User } from "@vh/database";

/** Column limits: name is free text, email follows RFC 5321 (320). */
export const USER_LIMITS = { name: 120, email: 320 } as const;

const trim = Transform(({ value }) => (typeof value === "string" ? value.trim() : value));
const trimLower = Transform(({ value }) =>
  typeof value === "string" ? value.trim().toLowerCase() : value,
);

export class CreateUserDto {
  @trim
  @IsString()
  @IsNotEmpty()
  @MaxLength(USER_LIMITS.name)
  name!: string;

  @trimLower
  @IsEmail()
  @MaxLength(USER_LIMITS.email)
  email!: string;

  @IsEnum(UserRole)
  role!: UserRole;
}

export class UpdateUserDto {
  @trim
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(USER_LIMITS.name)
  name?: string;

  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

/** User as returned by the admin API — never includes credentials. */
export type PublicUser = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  emailVerified: boolean;
  mustChangePassword: boolean;
  /** TOTP set up (Better Auth twoFactor plugin). */
  twoFactorEnabled: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    active: user.active !== false,
    emailVerified: user.emailVerified,
    mustChangePassword: user.mustChangePassword,
    twoFactorEnabled: user.twoFactorEnabled === true,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

/** Response of create / reset-password. `temporaryPassword` only when it could not be e-mailed. */
export type UserCredentialsResult = {
  user: PublicUser;
  temporaryPassword?: string;
  emailed: boolean;
};

export type UserDeleteResult =
  | { deleted: true }
  | { deactivated: true; reason: string };
