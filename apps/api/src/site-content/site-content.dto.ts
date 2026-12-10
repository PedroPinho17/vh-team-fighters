import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  MaxLength,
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
