import {
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  ValidateIf,
} from "class-validator";
import { SponsorTier } from "@vh/database";

export class UpsertSponsorDto {
  @IsString()
  name!: string;

  @IsString()
  logoUrl!: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  websiteUrl?: string | null;

  @IsEnum(SponsorTier)
  tier!: SponsorTier;

  @IsOptional()
  @IsNumber()
  order?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsNumber()
  amountCents?: number | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  counterpartNotes?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  startsAt?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  endsAt?: string | null;
}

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
