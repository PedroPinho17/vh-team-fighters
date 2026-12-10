import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from "class-validator";
import { Type } from "class-transformer";
import { IsOptionalPhone } from "../common/validators";

export const MAP_EMBED_URL_PATTERN = /^https:\/\/www\.google\.com\/maps\/embed(?:[/?][^\s"'<>]*)?$/;

class OpeningHourDto {
  @IsString()
  day!: string;

  @IsOptional()
  @IsString()
  open?: string;

  @IsOptional()
  @IsString()
  close?: string;

  @IsOptional()
  @IsBoolean()
  closed?: boolean;
}

export class UpdateContactDto {
  @IsOptional()
  @IsString()
  address?: string;

  // Optional; null or "" clears it. Otherwise it must be a Google Maps embed URL
  // (the only origin allowed by the web CSP frame-src).
  @IsOptional()
  @ValidateIf((_, v) => v != null && v !== "")
  @IsString()
  @MaxLength(2048)
  @Matches(MAP_EMBED_URL_PATTERN, {
    message: "mapEmbedUrl tem de começar por https://www.google.com/maps/embed",
  })
  mapEmbedUrl?: string | null;

  @IsOptional()
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @IsNumber()
  longitude?: number;

  @IsOptional()
  @IsString()
  @IsOptionalPhone()
  phone?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  instagramUrl?: string;

  @IsOptional()
  @IsString()
  facebookUrl?: string;

  @IsOptional()
  @IsString()
  youtubeUrl?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OpeningHourDto)
  openingHours?: OpeningHourDto[];
}
