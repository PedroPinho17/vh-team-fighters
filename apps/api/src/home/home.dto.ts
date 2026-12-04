import { IsArray, IsObject, IsOptional, IsString, ValidateIf } from "class-validator";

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
  clubIntro?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  quickInfoCtaLabel?: string | null;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  sectionOrder?: string[];

  @IsOptional()
  @IsObject()
  sectionVisibility?: Record<string, boolean>;
}
