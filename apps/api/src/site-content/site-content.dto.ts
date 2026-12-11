import { Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsEmail,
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

/** "" (or spaces) = not sent; numeric strings become numbers; null stays null so it fails IsInt. */
function optionalIntTransform({ value }: { value: unknown }) {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : Number(trimmed);
}

/** NOT NULL limit columns: skip when omitted, but reject null (unlike IsOptional). */
const whenSent = ValidateIf((_: unknown, v: unknown) => v !== undefined);

export class NavLinkDto {
  /** Site path ("/eventos") or absolute http(s) URL — never javascript:/data:. */
  @IsSafeUrl({ allowRelative: true })
  @MaxLength(URL_MAX_LENGTH)
  href!: string;

  @IsString()
  @MaxLength(80)
  label!: string;
}

/** Which permission may change each limit through PUT /api/admin/site-limits. */
export const SITE_LIMIT_PERMISSIONS = {
  scheduleNoticeDaysAhead: "site.horarios",
  homeNewsCount: "site.home",
  homeEventsCount: "site.home",
  homeFeaturedMax: "site.home",
  footerSponsorsMax: "site.patrocinadores",
} as const;

/**
 * Display limits each area edits from its own page (Horários, Página inicial, Patrocinadores).
 * Mirrors the SiteSettings CHECKs. Also the base of UpdateSiteSettingsDto.
 */
export class UpdateSiteLimitsDto {
  @whenSent
  @Transform(optionalIntTransform)
  @IsInt({ message: "Os dias de aviso de horários têm de ser um número inteiro." })
  @Min(1, { message: "Os dias de aviso de horários têm de ser entre 1 e 60." })
  @Max(60, { message: "Os dias de aviso de horários têm de ser entre 1 e 60." })
  scheduleNoticeDaysAhead?: number;

  @whenSent
  @Transform(optionalIntTransform)
  @IsInt({ message: "O número de notícias tem de ser um número inteiro." })
  @Min(1, { message: "O número de notícias tem de ser entre 1 e 12." })
  @Max(12, { message: "O número de notícias tem de ser entre 1 e 12." })
  homeNewsCount?: number;

  @whenSent
  @Transform(optionalIntTransform)
  @IsInt({ message: "O número de eventos tem de ser um número inteiro." })
  @Min(1, { message: "O número de eventos tem de ser entre 1 e 12." })
  @Max(12, { message: "O número de eventos tem de ser entre 1 e 12." })
  homeEventsCount?: number;

  @whenSent
  @Transform(optionalIntTransform)
  @IsInt({ message: "O máximo em destaque tem de ser um número inteiro." })
  @Min(1, { message: "O máximo em destaque tem de ser entre 1 e 12." })
  @Max(12, { message: "O máximo em destaque tem de ser entre 1 e 12." })
  homeFeaturedMax?: number;

  @whenSent
  @Transform(optionalIntTransform)
  @IsInt({ message: "O máximo de patrocinadores no rodapé tem de ser um número inteiro." })
  @Min(0, { message: "O máximo de patrocinadores no rodapé tem de ser entre 0 e 24." })
  @Max(24, { message: "O máximo de patrocinadores no rodapé tem de ser entre 0 e 24." })
  footerSponsorsMax?: number;
}

export class UpdateSiteSettingsDto extends UpdateSiteLimitsDto {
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

  /** Days before an association event to show the top bar (0 = off). */
  @whenSent
  @Transform(optionalIntTransform)
  @IsInt({ message: "Os dias da barra da associação têm de ser um número inteiro." })
  @Min(0, { message: "Os dias da barra da associação têm de ser entre 0 e 60." })
  @Max(60, { message: "Os dias da barra da associação têm de ser entre 0 e 60." })
  associationBarDaysBefore?: number;

  /** Inbox for enrollment emails (admin-only). Empty/null clears. */
  @IsOptional()
  @Transform(({ value }) => {
    if (value == null) return value;
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed === "" ? null : trimmed;
  })
  @ValidateIf((_, v) => v != null)
  @IsEmail({}, { message: "Indica um email válido para receber os pedidos de inscrição." })
  @MaxLength(200)
  enrollmentNotifyEmail?: string | null;

  /** PWA short_name; empty/null clears (fallback chain applies). Max 12. */
  @IsOptional()
  @Transform(({ value }) => {
    if (value == null) return value;
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed === "" ? null : trimmed;
  })
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(12, { message: "O nome curto da app tem no máximo 12 caracteres." })
  appShortName?: string | null;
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
