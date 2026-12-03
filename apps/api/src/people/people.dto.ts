import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  ValidateIf,
} from "class-validator";
import { PersonRole } from "@vh/database";

export class UpsertPersonDto {
  @IsEnum(PersonRole)
  role!: PersonRole;

  @IsString()
  name!: string;

  @IsString()
  bio!: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  photoKey?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsNumber()
  weightKg?: number | null;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  titles?: string[];

  @IsOptional()
  @IsNumber()
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  published?: boolean;
}
