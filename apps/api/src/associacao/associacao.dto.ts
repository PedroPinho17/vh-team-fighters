import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from "class-validator";
import { AssociationPostCategory } from "@vh/database";
import { IsSafeUrl, PG_INT_MAX, URL_MAX_LENGTH } from "../common/validators";

export class UpsertAssociationPostDto {
  @IsString()
  @MaxLength(200)
  title!: string;

  @IsEnum(AssociationPostCategory)
  category!: AssociationPostCategory;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsISO8601({ strict: true })
  eventDate?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(50)
  eventTimeLabel?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(5000)
  description?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsSafeUrl({ allowRelative: true, allowMediaKey: true })
  @MaxLength(URL_MAX_LENGTH)
  imageUrl?: string | null;

  @IsOptional()
  @IsBoolean()
  whatsappReservationEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  published?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(PG_INT_MAX)
  order?: number;
}
