import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  ValidateIf,
} from "class-validator";

export class UpsertModalityDto {
  @IsString()
  slug!: string;

  @IsString()
  name!: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  shortDescription?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  description?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  imageUrl?: string | null;

  @IsOptional()
  @IsNumber()
  order?: number;

  @IsOptional()
  @IsBoolean()
  published?: boolean;
}
