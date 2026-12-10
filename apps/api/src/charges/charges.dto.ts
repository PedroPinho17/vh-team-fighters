import { Transform } from "class-transformer";
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from "class-validator";
import { PaymentMethod, PlanKind } from "@vh/database";
import { MAX_CHARGE_AMOUNT_CENTS, PG_INT_MAX } from "@vh/shared";

export class GenerateChargesDto {
  /** `YYYY-MM` (monthly) or `YYYY` (annual). Cycle is validated in the service. */
  @IsString()
  @Matches(/^\d{4}(-\d{2})?$/, {
    message: "Período inválido. Use YYYY-MM para mensalidades ou YYYY para quotas anuais.",
  })
  period!: string;

  @IsEnum(PlanKind)
  kind!: PlanKind;
}

export class WaiveChargeDto {
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: "Indique o motivo da dispensa." })
  @MaxLength(500)
  waivedReason!: string;
}

export class RecordPaymentDto {
  @IsEnum(PaymentMethod)
  method!: PaymentMethod;

  /**
   * Optional. If sent, must equal the charge's memberId; the service always
   * persists Charge.memberId and never trusts a divergent client value.
   */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  memberId?: string | null;

  /** Defaults to the remaining amount of the charge (never more than what is owed). */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(PG_INT_MAX)
  amountCents?: number;

  @IsOptional()
  @IsDateString()
  paidAt?: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(120)
  reference?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(2000)
  notes?: string | null;
}

const trimString = ({ value }: { value: unknown }) =>
  typeof value === "string" ? value.trim() : value;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATE_MESSAGE = "Data inválida (use AAAA-MM-DD).";

export class CreateOneOffChargeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  memberId!: string;

  /**
   * Optional plan. Without it, an athlete's one-off is a plan-less MONTHLY charge (athletes
   * have no plan; the training plan is deprecated) and a sócio's uses their membership plan.
   */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  planId?: string;

  /** Only used with the fallback above: TRAINING = athlete one-off, MEMBERSHIP = quota plan. */
  @IsOptional()
  @IsEnum(PlanKind)
  kind?: PlanKind;

  @IsInt()
  @Min(1)
  @Max(MAX_CHARGE_AMOUNT_CENTS)
  amountCents!: number;

  @Matches(ISO_DATE_RE, { message: ISO_DATE_MESSAGE })
  dueDate!: string;

  /** Not a Charge column: kept in the CHARGE_CREATED audit metadata only. */
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  description?: string;
}

export class UpdateChargeDto {
  @IsOptional()
  @Matches(ISO_DATE_RE, { message: ISO_DATE_MESSAGE })
  dueDate?: string;

  /** Not a Charge column: recorded in the CHARGE_UPDATED audit metadata only. */
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  description?: string;
}

export class EnsureMonthlyDto {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}$/, { message: "Período inválido. Use YYYY-MM." })
  period?: string;
}

export class OverrideChargeAmountDto {
  @IsInt()
  @Min(0)
  @Max(MAX_CHARGE_AMOUNT_CENTS)
  amountCents!: number;

  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: "Indique o motivo da alteração." })
  @MaxLength(500)
  reason!: string;
}

export class RecordMemberPaymentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  memberId!: string;

  /** A lump sum may settle several charges: bounded by the total owed, not per charge. */
  @IsInt()
  @Min(1)
  @Max(PG_INT_MAX)
  amountCents!: number;

  @IsEnum(PaymentMethod)
  method!: PaymentMethod;

  @IsOptional()
  @IsDateString()
  paidAt?: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(120)
  reference?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(2000)
  notes?: string | null;
}
