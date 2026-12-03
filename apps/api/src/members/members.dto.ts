import { applyDecorators } from "@nestjs/common";
import { Transform } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from "class-validator";
import { MemberStatus } from "@vh/database";

/** Column sizes from the MembersPaymentsCharges migration (VARCHAR(n)) — over-long input is a 400, not a 500. */
export const MEMBER_LIMITS = {
  fullName: 200,
  email: 320,
  phone: 40,
  nif: 20,
  guardianName: 200,
  memberNumber: 40,
  notes: 5000,
  id: 64,
  date: 10,
  address: 500,
  citizenCardNumber: 32,
  photoKey: 300,
} as const;

const trim = Transform(({ value }) => (typeof value === "string" ? value.trim() : value));

/** Optional, nullable string with a max length. */
function OptionalString(max: number) {
  return applyDecorators(
    IsOptional(),
    ValidateIf((_, v) => v != null),
    IsString(),
    MaxLength(max),
  );
}

/** Optional, nullable e-mail ("" / null clear it; anything else must be a valid address). */
function OptionalEmail() {
  return applyDecorators(
    trim,
    IsOptional(),
    ValidateIf((_, v) => v != null && v !== ""),
    IsEmail({}, { message: "$property tem de ser um email válido." }),
    MaxLength(MEMBER_LIMITS.email),
  );
}

export class UpsertMemberDto {
  @IsString()
  @MaxLength(MEMBER_LIMITS.fullName)
  fullName!: string;

  @OptionalEmail()
  email?: string | null;

  @OptionalString(MEMBER_LIMITS.phone)
  phone?: string | null;

  @OptionalString(MEMBER_LIMITS.nif)
  nif?: string | null;

  @OptionalString(MEMBER_LIMITS.date)
  birthDate?: string | null;

  @OptionalString(MEMBER_LIMITS.guardianName)
  guardianName?: string | null;

  @OptionalString(MEMBER_LIMITS.phone)
  guardianPhone?: string | null;

  @OptionalEmail()
  guardianEmail?: string | null;

  @IsOptional()
  @IsBoolean()
  isAthlete?: boolean;

  @IsOptional()
  @IsBoolean()
  isMember?: boolean;

  @OptionalString(MEMBER_LIMITS.memberNumber)
  memberNumber?: string | null;

  @IsOptional()
  @IsEnum(MemberStatus)
  status?: MemberStatus;

  @OptionalString(MEMBER_LIMITS.id)
  trainingPlanId?: string | null;

  @OptionalString(MEMBER_LIMITS.id)
  membershipPlanId?: string | null;

  @OptionalString(MEMBER_LIMITS.id)
  personId?: string | null;

  @OptionalString(MEMBER_LIMITS.notes)
  notes?: string | null;

  @OptionalString(MEMBER_LIMITS.photoKey)
  photoKey?: string | null;

  @OptionalString(MEMBER_LIMITS.address)
  address?: string | null;

  /** Optional. Never exported, logged, or sent to the assistant. */
  @OptionalString(MEMBER_LIMITS.citizenCardNumber)
  citizenCardNumber?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(MEMBER_LIMITS.id, { each: true })
  modalityIds?: string[];

  @OptionalString(MEMBER_LIMITS.date)
  joinedAt?: string | null;
}

export class ConvertEnrollmentDto {
  @OptionalString(MEMBER_LIMITS.id)
  trainingPlanId?: string | null;

  @IsOptional()
  @IsBoolean()
  isMember?: boolean;

  @OptionalString(MEMBER_LIMITS.id)
  membershipPlanId?: string | null;

  @OptionalString(MEMBER_LIMITS.memberNumber)
  memberNumber?: string | null;

  @OptionalString(MEMBER_LIMITS.notes)
  notes?: string | null;
}

/** PATCH body: every field optional. */
export class PatchMemberDto {
  @IsOptional()
  @IsString()
  @MaxLength(MEMBER_LIMITS.fullName)
  fullName?: string;

  @OptionalEmail()
  email?: string | null;

  @OptionalString(MEMBER_LIMITS.phone)
  phone?: string | null;

  @OptionalString(MEMBER_LIMITS.nif)
  nif?: string | null;

  @OptionalString(MEMBER_LIMITS.date)
  birthDate?: string | null;

  @OptionalString(MEMBER_LIMITS.guardianName)
  guardianName?: string | null;

  @OptionalString(MEMBER_LIMITS.phone)
  guardianPhone?: string | null;

  @OptionalEmail()
  guardianEmail?: string | null;

  @IsOptional()
  @IsBoolean()
  isAthlete?: boolean;

  @IsOptional()
  @IsBoolean()
  isMember?: boolean;

  @OptionalString(MEMBER_LIMITS.memberNumber)
  memberNumber?: string | null;

  @IsOptional()
  @IsEnum(MemberStatus)
  status?: MemberStatus;

  @OptionalString(MEMBER_LIMITS.id)
  trainingPlanId?: string | null;

  @OptionalString(MEMBER_LIMITS.id)
  membershipPlanId?: string | null;

  @OptionalString(MEMBER_LIMITS.id)
  personId?: string | null;

  @OptionalString(MEMBER_LIMITS.notes)
  notes?: string | null;

  @OptionalString(MEMBER_LIMITS.photoKey)
  photoKey?: string | null;

  @OptionalString(MEMBER_LIMITS.address)
  address?: string | null;

  @OptionalString(MEMBER_LIMITS.citizenCardNumber)
  citizenCardNumber?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(MEMBER_LIMITS.id, { each: true })
  modalityIds?: string[];

  @OptionalString(MEMBER_LIMITS.date)
  joinedAt?: string | null;
}
