import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from "class-validator";
import { PG_INT_MAX } from "../common/validators";

export class UpsertFaqDto {
  @IsString()
  @MaxLength(500)
  question!: string;

  @IsString()
  @MaxLength(5000)
  answer!: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(100)
  category?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(PG_INT_MAX)
  order?: number;

  @IsOptional()
  @IsBoolean()
  published?: boolean;
}
