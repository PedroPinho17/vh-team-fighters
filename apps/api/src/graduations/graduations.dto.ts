import { Type } from "class-transformer";
import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from "class-validator";
import {
  GRADUATION_CANDIDATE_OUTCOMES,
  HEX_COLOR_PATTERN,
  type GraduationCandidateOutcome,
} from "@vh/shared";

export class CreateRankDto {
  @IsString()
  modalityId!: string;

  @IsString()
  @MaxLength(80)
  name!: string;

  @IsString()
  @Matches(HEX_COLOR_PATTERN, { message: "A cor deve ser um código hexadecimal de 6 dígitos." })
  colorHex!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sortOrder?: number;
}

export class UpdateRankDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsString()
  @Matches(HEX_COLOR_PATTERN, { message: "A cor deve ser um código hexadecimal de 6 dígitos." })
  colorHex?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sortOrder?: number;
}

export class RankPresetDto {
  @IsString()
  modalityId!: string;
}

export class ReorderRanksDto {
  @IsString()
  modalityId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsString({ each: true })
  orderedIds!: string[];
}

export class UpsertMemberGraduationDto {
  @IsString()
  modalityId!: string;

  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  currentRankId!: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "A data de promoção é inválida." })
  promotedAt?: string | null;

  @IsOptional()
  @IsBoolean()
  showOnPublicPage?: boolean;

  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(2000)
  notes?: string | null;
}

export class CreateSessionDto {
  @IsString()
  modalityId!: string;

  @IsString()
  @MaxLength(160)
  title!: string;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "A data do exame é inválida." })
  examDate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  examTime?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  location?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  priceCents?: number;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  notes?: string | null;

  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  memberIds!: string[];
}

export class UpdateSessionDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  title?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "A data do exame é inválida." })
  examDate?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(10)
  examTime?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(200)
  location?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  priceCents?: number;

  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(4000)
  notes?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  memberIds?: string[];
}

export class NotifySessionDto {
  @IsIn(["EMAIL", "WHATSAPP", "EMAIL_AND_WHATSAPP"])
  channel!: "EMAIL" | "WHATSAPP" | "EMAIL_AND_WHATSAPP";

  @IsOptional()
  @IsString()
  @MaxLength(200)
  subject?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  message?: string;
}

export class SessionResultItemDto {
  @IsString()
  memberId!: string;

  @IsIn([...GRADUATION_CANDIDATE_OUTCOMES])
  outcome!: GraduationCandidateOutcome;

  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsUUID()
  awardedRankId?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(2000)
  notes?: string | null;
}

export class RecordSessionResultsDto {
  @IsOptional()
  @IsBoolean()
  finalize?: boolean;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => SessionResultItemDto)
  results!: SessionResultItemDto[];
}
