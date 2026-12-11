import { Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from "class-validator";
import { IsSafeUrl, URL_MAX_LENGTH } from "../common/validators";

export class NavLinkDto {
  /** Site path ("/eventos") or absolute http(s) URL — never javascript:/data:. */
  @IsSafeUrl({ allowRelative: true })
  @MaxLength(URL_MAX_LENGTH)
  href!: string;

  @IsString()
  @MaxLength(80)
  label!: string;
}

export class UpdateSiteSettingsDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  clubName?: string;

  /** Crest wordmark line 1 — only SUPER_ADMIN may change. */
  @IsOptional()
  @IsString()
  @MaxLength(40)
  headerBrandLine1?: string;

  /** Crest wordmark line 2 — only SUPER_ADMIN may change; empty = single-line. */
  @IsOptional()
  @IsString()
  @MaxLength(40)
  headerBrandLine2?: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(500)
  footerSlogan?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(200)
  defaultSeoTitle?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(500)
  defaultSeoDescription?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => NavLinkDto)
  navigationLinks?: NavLinkDto[];

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(1000)
  associationHours?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(500)
  associationAddress?: string | null;

  /** Association map latitude; null clears. Range [-90, 90]. */
  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 7 })
  @Min(-90)
  @Max(90)
  associationLatitude?: number | null;

  /** Association map longitude; null clears. Range [-180, 180]. */
  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 7 })
  @Min(-180)
  @Max(180)
  associationLongitude?: number | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsSafeUrl()
  @MaxLength(URL_MAX_LENGTH)
  associationInstagram?: string | null;

  /** WhatsApp link, e.g. https://wa.me/3519xxxxxxxx */
  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsSafeUrl()
  @MaxLength(URL_MAX_LENGTH)
  associationWhatsapp?: string | null;

  /**
   * Association logo media key (`branding/…`) or null/empty to clear.
   * Branding folder is enforced in SiteContentService.updateSettings.
   */
  @IsOptional()
  @ValidateIf((_, v) => v != null && v !== "")
  @IsSafeUrl({ allowMediaKey: true })
  @MaxLength(URL_MAX_LENGTH)
  associationLogoKey?: string | null;

  /** World-titles KPI on /lutadores; null/"" clears (hides the second stat). Range 0–999. */
  @IsOptional()
  @Transform(({ value }) => {
    if (value === "" || value === null || value === undefined) {
      return value === "" ? null : value;
    }
    return typeof value === "string" ? Number(value) : value;
  })
  @ValidateIf((_, v) => v != null)
  @IsInt()
  @Min(0)
  @Max(999)
  fightersWorldTitlesCount?: number | null;

  /** World-titles KPI label; null/empty → UI fallback «títulos mundiais». Max 40. */
  @IsOptional()
  @Transform(({ value }) => {
    if (value == null) return value;
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed === "" ? null : trimmed;
  })
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(40)
  fightersWorldTitlesLabel?: string | null;
}

export class UpdatePageContentDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(2000)
  intro?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(50_000)
  bodyMarkdown?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(200)
  seoTitle?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(500)
  seoDescription?: string | null;
}

/** Admin-only Nominatim geocode request. */
export class GeocodeAddressDto {
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  address!: string;
}
