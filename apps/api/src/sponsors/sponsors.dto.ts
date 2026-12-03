import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from "class-validator";
import { SponsorTier } from "@vh/database";
import { IsSafeUrl, PG_INT_MAX, URL_MAX_LENGTH } from "../common/validators";

export class UpsertSponsorDto {
  @IsString()
  @MaxLength(200)
  name!: string;

  /** Uploaded media path or absolute http(s) URL. */
  @IsSafeUrl({ allowRelative: true, allowMediaKey: true })
  @MaxLength(URL_MAX_LENGTH)
  logoUrl!: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsSafeUrl()
  @MaxLength(URL_MAX_LENGTH)
  websiteUrl?: string | null;

  @IsEnum(SponsorTier)
  tier!: SponsorTier;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(PG_INT_MAX)
  order?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsInt()
  @Min(0)
  @Max(PG_INT_MAX)
  amountCents?: number | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(5000)
  counterpartNotes?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsISO8601({ strict: true })
  startsAt?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsISO8601({ strict: true })
  endsAt?: string | null;
}

/** Backoffice-only fields: readable/writable only by ADMIN and SUPER_ADMIN. */
export const SPONSOR_INTERNAL_FIELDS = [
  "amountCents",
  "counterpartNotes",
  "startsAt",
  "endsAt",
] as const;

export type PublicSponsorDto = {
  id: string;
  name: string;
  logoUrl: string;
  websiteUrl: string | null;
  tier: SponsorTier;
  order: number;
};
