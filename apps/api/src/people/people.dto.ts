import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from "class-validator";
import { PersonRole } from "@vh/database";

export class UpsertPersonDto {
  @IsEnum(PersonRole)
  role!: PersonRole;

  @IsString()
  name!: string;

  @IsString()
  bio!: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  photoKey?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsNumber()
  weightKg?: number | null;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  titles?: string[];

  @IsOptional()
  @IsNumber()
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  published?: boolean;

  /** «Autorização para publicação» (RGPD): required when `published` is true. */
  @IsOptional()
  @IsBoolean()
  publicationConsent?: boolean;

  /** «Mostrar na página inicial» — at most HOME_FEATURED_MAX per role. */
  @IsOptional()
  @IsBoolean()
  featuredOnHome?: boolean;

  /** All modalities for this profile (unique ids). Omit on PUT to leave links unchanged. */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  modalityIds?: string[];

  /** Principal modality; must be one of `modalityIds` when several are selected. Prefer this over `modalityId`. */
  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(64)
  primaryModalityId?: string | null;

  /**
   * Back-compat alias for the principal modality. If only this is sent (no `modalityIds`),
   * it is treated as a single-modality selection.
   */
  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(64)
  modalityId?: string | null;
}

/** Quick toggle from the backoffice list. */
export class SetPersonHomeFeaturedDto {
  @IsBoolean()
  featuredOnHome!: boolean;
}