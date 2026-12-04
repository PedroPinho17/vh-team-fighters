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
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(64)
  memberId?: string | null;

  /** Defaults to the remaining amount of the charge. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2147483647)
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
