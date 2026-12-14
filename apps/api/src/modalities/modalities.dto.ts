import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from "class-validator";
import { MODALITY_CATEGORIES, type ModalityCategory } from "@vh/shared";
import { IsSafeUrl, PG_INT_MAX, URL_MAX_LENGTH } from "../common/validators";

/** Lowercase words separated by single hyphens: "kickboxing", "muay-thai". */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export class UpsertModalityDto {
  @IsString()
  @MaxLength(100)
  @Matches(SLUG_PATTERN, {
    message: "slug só pode ter letras minúsculas, números e hífens (ex.: muay-thai).",
  })
  slug!: string;

  @IsString()
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(300)
  shortDescription?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(5000)
  description?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsSafeUrl({ allowRelative: true, allowMediaKey: true })
  @MaxLength(URL_MAX_LENGTH)
  imageUrl?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(PG_INT_MAX)
  order?: number;

  @IsOptional()
  @IsBoolean()
  published?: boolean;

  /** «Mostrar na página inicial» — at most HOME_FEATURED_MAX modalities. */
  @IsOptional()
  @IsBoolean()
  featuredOnHome?: boolean;

  /** Fixed category; null clears it. */
  @IsOptional()
  @IsIn(MODALITY_CATEGORIES, { message: "Escolhe uma categoria da lista." })
  category?: ModalityCategory | null;
}

/** Quick toggle from the backoffice list. */
export class SetHomeFeaturedDto {
  @IsBoolean()
  featuredOnHome!: boolean;
}
