import { Type } from "class-transformer";
import {
  IsArray,
  IsOptional,
  IsString,
  ValidateIf,
  ValidateNested,
} from "class-validator";

export class NavLinkDto {
  @IsString()
  href!: string;

  @IsString()
  label!: string;
}

export class UpdateSiteSettingsDto {
  @IsOptional()
  @IsString()
  clubName?: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  footerSlogan?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  defaultSeoTitle?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  defaultSeoDescription?: string | null;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => NavLinkDto)
  navigationLinks?: NavLinkDto[];

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  associationHours?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  associationAddress?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  associationInstagram?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  associationWhatsapp?: string | null;
}

export class UpdatePageContentDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  intro?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  bodyMarkdown?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  seoTitle?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  seoDescription?: string | null;
}
