import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  ValidateBy,
  ValidateIf,
  type ValidationOptions,
} from "class-validator";
import { HeroImageMode } from "@vh/database";
import { HOME_SECTION_KEYS, isHeroImagePosition } from "@vh/shared";

const KNOWN_SECTION_KEYS: readonly string[] = HOME_SECTION_KEYS;

/** Plain object whose keys are all known home sections and whose values are all booleans. */
export function isHomeSectionVisibility(value: unknown): boolean {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  return Object.entries(value as Record<string, unknown>).every(
    ([key, flag]) => KNOWN_SECTION_KEYS.includes(key) && typeof flag === "boolean",
  );
}

export function IsHomeSectionVisibility(validationOptions?: ValidationOptions) {
  return ValidateBy(
    {
      name: "isHomeSectionVisibility",
      validator: {
        validate: (value: unknown) => isHomeSectionVisibility(value),
        defaultMessage: () =>
          `$property tem de ser um objeto apenas com secções conhecidas (${HOME_SECTION_KEYS.join(", ")}) e valores booleanos.`,
      },
    },
    validationOptions,
  );
}

export function IsHeroImagePosition(validationOptions?: ValidationOptions) {
  return ValidateBy(
    {
      name: "isHeroImagePosition",
      validator: {
        validate: (value: unknown) => isHeroImagePosition(value),
        defaultMessage: () =>
          `$property tem de ser uma palavra-chave CSS (ex. center, top left) ou "x% y%" com 0–100.`,
      },
    },
    validationOptions,
  );
}

export class UpdateHomeDto {
  @IsString()
  heroTitle!: string;

  @IsString()
  heroSubtitle!: string;

  @IsString()
  bodyText!: string;

  @IsString()
  ctaPrimaryLabel!: string;

  @IsString()
  ctaPrimaryHref!: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  ctaSecondaryLabel?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  ctaSecondaryHref?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  heroImageKey?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null && v !== "")
  @IsString()
  @IsHeroImagePosition()
  heroImagePosition?: string | null;

  /** Omitted on PUT keeps the stored value (stripUndefined). Explicit null is rejected. */
  @ValidateIf((_, v) => v !== undefined)
  @IsEnum(HeroImageMode)
  heroImageMode?: HeroImageMode;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  logoKey?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  faviconKey?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(2000)
  clubIntro?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(80)
  quickInfoCtaLabel?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(HOME_SECTION_KEYS.length)
  @IsIn([...HOME_SECTION_KEYS], { each: true })
  sectionOrder?: string[];

  // IsOptional only skips undefined here: an explicit null must be rejected.
  @ValidateIf((_, v) => v !== undefined)
  @IsHomeSectionVisibility()
  sectionVisibility?: Record<string, boolean>;
}
