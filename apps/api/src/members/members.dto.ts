import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  ValidateIf,
} from "class-validator";
import { MemberStatus } from "@vh/database";

export class UpsertMemberDto {
  @IsString()
  fullName!: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  email?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  phone?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  nif?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  birthDate?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  guardianName?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  guardianPhone?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  guardianEmail?: string | null;

  @IsOptional()
  @IsBoolean()
  isAthlete?: boolean;

  @IsOptional()
  @IsBoolean()
  isMember?: boolean;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  memberNumber?: string | null;

  @IsOptional()
  @IsEnum(MemberStatus)
  status?: MemberStatus;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  trainingPlanId?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  membershipPlanId?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  personId?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  notes?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  joinedAt?: string | null;
}

export class ConvertEnrollmentDto {
  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  trainingPlanId?: string | null;

  @IsOptional()
  @IsBoolean()
  isMember?: boolean;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  membershipPlanId?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  memberNumber?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  notes?: string | null;
}

/** PATCH body: every field optional. */
export class PatchMemberDto {
  @IsOptional()
  @IsString()
  fullName?: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  email?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  phone?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  nif?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  birthDate?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  guardianName?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  guardianPhone?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  guardianEmail?: string | null;

  @IsOptional()
  @IsBoolean()
  isAthlete?: boolean;

  @IsOptional()
  @IsBoolean()
  isMember?: boolean;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  memberNumber?: string | null;

  @IsOptional()
  @IsEnum(MemberStatus)
  status?: MemberStatus;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  trainingPlanId?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  membershipPlanId?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  personId?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  notes?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  joinedAt?: string | null;
}
