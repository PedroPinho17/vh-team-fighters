import {
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  ValidateIf,
} from "class-validator";
import { AssociationPostCategory } from "@vh/database";

export class UpsertAssociationPostDto {
  @IsString()
  title!: string;

  @IsEnum(AssociationPostCategory)
  category!: AssociationPostCategory;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  eventDate?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  eventTimeLabel?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  description?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  imageUrl?: string | null;

  @IsOptional()
  @IsBoolean()
  whatsappReservationEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  published?: boolean;

  @IsOptional()
  @IsNumber()
  order?: number;
}
