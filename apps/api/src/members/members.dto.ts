import { applyDecorators } from "@nestjs/common";
import { Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from "class-validator";
import { MemberStatus } from "@vh/database";
import { MAX_CHARGE_AMOUNT_CENTS } from "@vh/shared";
import { IsOptionalPhone, IsOptionalPtNif } from "../common/validators";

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
  waiverNote: 200,
  /** 1 000,00 EUR: same ceiling as any single charge. */
  amountCents: MAX_CHARGE_AMOUNT_CENTS,
} as const;

export const REGISTRATION_MODES = ["CHARGE", "LEGACY", "EXEMPT"] as const;
export type RegistrationMode = (typeof REGISTRATION_MODES)[number];

/**
 * «Taxa de inscrição» of a new athlete: charge it (settings fee or the typed amount),
 * «Anterior à app» (not charged), or «Isenta» (with a required short reason).
 */
export class RegistrationChoiceDto {
  @IsIn(REGISTRATION_MODES as unknown as string[], {
    message: "Opção de inscrição inválida (CHARGE, LEGACY ou EXEMPT).",
  })
  mode!: RegistrationMode;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsInt({ message: "O valor da inscrição tem de ser um número inteiro de cêntimos." })
  @Min(1, { message: "O valor da inscrição tem de ser positivo. Para não cobrar, escolhe «Isenta»." })
  @Max(MEMBER_LIMITS.amountCents, { message: "O valor da inscrição é demasiado alto." })
  amountCents?: number | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(MEMBER_LIMITS.waiverNote)
  reason?: string | null;
}

/** Optional per-athlete monthly amount (null = price from the modalities). */
function OptionalMonthlyFee() {
  return applyDecorators(
    IsOptional(),
    ValidateIf((_, v) => v != null),
    IsInt({ message: "A mensalidade tem de ser um número inteiro de cêntimos." }),
    Min(0),
    Max(MEMBER_LIMITS.amountCents, { message: "A mensalidade é demasiado alta." }),
  );
}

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
  @IsOptionalPhone()
  phone?: string | null;

  @OptionalString(MEMBER_LIMITS.nif)
  @IsOptionalPtNif()
  nif?: string | null;

  @OptionalString(MEMBER_LIMITS.date)
  birthDate?: string | null;

  @OptionalString(MEMBER_LIMITS.guardianName)
  guardianName?: string | null;

  @OptionalString(MEMBER_LIMITS.phone)
  @IsOptionalPhone()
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
  membershipPlanId?: string | null;

  /** Optional training plan (module «plans»): a pt-PT 400 while the module is off. */
  @OptionalString(MEMBER_LIMITS.id)
  trainingPlanId?: string | null;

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

  @OptionalMonthlyFee()
  monthlyFeeCents?: number | null;

  /** Athletes only. Omitted = charge the settings fee. */
  @IsOptional()
  @ValidateNested()
  @Type(() => RegistrationChoiceDto)
  registration?: RegistrationChoiceDto;

  /** Create even when a member with the same email / phone exists (after confirmation). */
  @IsOptional()
  @IsBoolean()
  force?: boolean;

  /** Athletes with email: send «Boas-vindas ao clube» after create (if SMTP and template enabled). */
  @IsOptional()
  @IsBoolean()
  sendWelcomeEmail?: boolean;

  /** Public request («Pedido de inscrição») this athlete is created from. */
  @OptionalString(MEMBER_LIMITS.id)
  enrollmentId?: string | null;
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
  @IsOptionalPhone()
  phone?: string | null;

  @OptionalString(MEMBER_LIMITS.nif)
  @IsOptionalPtNif()
  nif?: string | null;

  @OptionalString(MEMBER_LIMITS.date)
  birthDate?: string | null;

  @OptionalString(MEMBER_LIMITS.guardianName)
  guardianName?: string | null;

  @OptionalString(MEMBER_LIMITS.phone)
  @IsOptionalPhone()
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
  membershipPlanId?: string | null;

  /** Optional training plan (module «plans»): a pt-PT 400 while the module is off. */
  @OptionalString(MEMBER_LIMITS.id)
  trainingPlanId?: string | null;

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

  @OptionalMonthlyFee()
  monthlyFeeCents?: number | null;

  /** Links a public request to this member when it is reactivated from it. */
  @OptionalString(MEMBER_LIMITS.id)
  enrollmentId?: string | null;
}

/** Body for DELETE /api/admin/members/:id/permanent (SUPER_ADMIN only). */
/** «Autorização de publicação»: granted, by whom (default: guardian or athlete), role. */
export class PublicationConsentDto {
  @IsBoolean({ message: "Indica se a autorização foi dada." })
  granted!: boolean;

  @IsOptional()
  @IsIn(["SELF", "GUARDIAN"], {
    message: "Quem autorizou: o próprio atleta (SELF) ou o encarregado de educação (GUARDIAN).",
  })
  role?: "SELF" | "GUARDIAN";

  @IsOptional()
  @IsString()
  @MaxLength(200, { message: "O nome de quem autorizou tem no máximo 200 caracteres." })
  by?: string | null;
}

/** Anonymisation (RGPD art. 17) is confirmed by typing the athlete's name. */
export class AnonymiseMemberDto {
  @IsString({ message: "Escreve o nome do atleta para confirmar a anonimização." })
  @IsNotEmpty({ message: "Escreve o nome do atleta para confirmar a anonimização." })
  @MaxLength(MEMBER_LIMITS.fullName)
  confirmName!: string;
}

export class PermanentDeleteMemberDto {
  @IsString({ message: "Indique o nome do atleta para confirmar." })
  @IsNotEmpty({ message: "Indique o nome do atleta para confirmar." })
  @MaxLength(MEMBER_LIMITS.fullName)
  confirmName!: string;
}
