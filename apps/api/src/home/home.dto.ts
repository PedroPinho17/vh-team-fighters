import { Transform } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateBy,
  ValidateIf,
  type ValidationOptions,
} from "class-validator";
import { HeroImageMode } from "@vh/database";
import { IsSafeUrl, URL_MAX_LENGTH } from "../common/validators";
import {
  CLUB_HEADING_MAX,
  CLUB_LINK_LABEL_MAX,
  CLUB_PILLAR_ICONS,
  CLUB_PILLAR_TEXT_MAX,
  CLUB_PILLAR_TITLE_MAX,
  HOME_SECTION_KEYS,
  isHeroImagePosition,
} from "@vh/shared";

const KNOWN_SECTION_KEYS: readonly string[] = HOME_SECTION_KEYS;
const PILLAR_ICONS: readonly string[] = CLUB_PILLAR_ICONS;

const trimString = ({ value }: { value: unknown }) =>
  typeof value === "string" ? value.trim() : value;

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

  /** Site path ("/contactos") or http(s) URL: never javascript:, data: or "//host". */
  @IsSafeUrl(
    { allowRelative: true },
    {
      message:
        "O link do botão principal tem de ser um caminho do site começado por / ou um endereço http(s).",
    },
  )
  @MaxLength(URL_MAX_LENGTH)
  ctaPrimaryHref!: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  ctaSecondaryLabel?: string | null;

  /** Blank or null hides the secondary button; otherwise the same rule as the primary link. */
  @IsOptional()
  @ValidateIf((_, v) => v != null && v !== "")
  @IsSafeUrl(
    { allowRelative: true },
    {
      message:
        "O link do botão secundário tem de ser um caminho do site começado por / ou um endereço http(s).",
    },
  )
  @MaxLength(URL_MAX_LENGTH)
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

  /** Backoffice login image (branding folder); null = homepage hero image. */
  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  loginImageKey?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(2000)
  clubIntro?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: "O título da secção «O clube» não pode ficar em branco." })
  @MaxLength(CLUB_HEADING_MAX)
  clubHeading?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: "O texto do atalho para a história não pode ficar em branco." })
  @MaxLength(CLUB_LINK_LABEL_MAX)
  clubLinkLabel?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: "Escolhe um ícone da lista." })
  @IsIn([...PILLAR_ICONS], {
    message: `O ícone tem de ser um destes: ${PILLAR_ICONS.join(", ")}.`,
  })
  clubPillar1Icon?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: "O título do cartão 1 não pode ficar em branco." })
  @MaxLength(CLUB_PILLAR_TITLE_MAX)
  clubPillar1Title?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: "O texto do cartão 1 não pode ficar em branco." })
  @MaxLength(CLUB_PILLAR_TEXT_MAX)
  clubPillar1Text?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: "Escolhe um ícone da lista." })
  @IsIn([...PILLAR_ICONS], {
    message: `O ícone tem de ser um destes: ${PILLAR_ICONS.join(", ")}.`,
  })
  clubPillar2Icon?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: "O título do cartão 2 não pode ficar em branco." })
  @MaxLength(CLUB_PILLAR_TITLE_MAX)
  clubPillar2Title?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: "O texto do cartão 2 não pode ficar em branco." })
  @MaxLength(CLUB_PILLAR_TEXT_MAX)
  clubPillar2Text?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: "Escolhe um ícone da lista." })
  @IsIn([...PILLAR_ICONS], {
    message: `O ícone tem de ser um destes: ${PILLAR_ICONS.join(", ")}.`,
  })
  clubPillar3Icon?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: "O título do cartão 3 não pode ficar em branco." })
  @MaxLength(CLUB_PILLAR_TITLE_MAX)
  clubPillar3Title?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: "O texto do cartão 3 não pode ficar em branco." })
  @MaxLength(CLUB_PILLAR_TEXT_MAX)
  clubPillar3Text?: string | null;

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
