import { Transform } from "class-transformer";
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Matches,
  Min,
  ValidateIf,
} from "class-validator";

const trim = ({ value }: { value: unknown }) =>
  typeof value === "string" ? value.trim() : value;

export class PutBillingSettingsDto {
  @IsInt()
  @Min(0)
  @Max(2147483647)
  registrationFeeCents!: number;

  @IsBoolean()
  chargeRegistrationOnReactivate!: boolean;

  @IsBoolean()
  prorateFirstMonth!: boolean;

  /** «Nome do grupo do WhatsApp» (display only). Omitted = unchanged; empty = cleared. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120, { message: "O nome do grupo tem no máximo 120 caracteres." })
  whatsappGroupName?: string | null;

  @IsInt()
  @Min(1)
  @Max(28)
  monthlyDueDay!: number;

  @IsInt()
  @Min(1)
  @Max(28)
  monthlyGenerateDay!: number;

  @IsInt()
  @Min(0)
  @Max(15)
  graceDaysBeforeOverdue!: number;

  @IsInt()
  @Min(0)
  @Max(15)
  daysBeforeDueReminder!: number;

  @IsInt()
  @Min(0)
  @Max(30)
  daysAfterOverdueReminder!: number;

  /** «Hora de envio automático» dos emails de pagamento (HH:MM, Lisboa). Omitted = unchanged. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: "Indica uma hora válida no formato HH:MM (ex.: 09:00)." })
  reminderSendTime?: string;

  /** IBAN / MB WAY / notas nos emails de lembrete. Omitted = unchanged; empty = cleared. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(4000, { message: "As instruções têm no máximo 4000 caracteres." })
  paymentInstructions?: string | null;
}

export class UpsertPriceGroupDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @IsInt()
  @Min(0)
  @Max(2147483647)
  monthlyPriceCents!: number;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  addOnPriceCents?: number | null;

  @IsOptional()
  @IsInt()
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsBoolean()
  amountPendingConfirmation?: boolean;
}

export class PatchPriceGroupDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2147483647)
  monthlyPriceCents?: number;

  @IsOptional()
  @ValidateIf((_, v) => v !== undefined)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  addOnPriceCents?: number | null;

  @IsOptional()
  @IsInt()
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsBoolean()
  amountPendingConfirmation?: boolean;
}

export class PatchModalityPriceGroupDto {
  @ValidateIf((_, v) => v !== null)
  @IsOptional()
  @IsString()
  @MaxLength(64)
  priceGroupId?: string | null;
}