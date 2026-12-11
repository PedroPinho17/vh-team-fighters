import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from "class-validator";

export class UpsertGalleryDto {
  @IsString()
  imageKey!: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  alt?: string | null;

  /** Existing album id; null = no album. */
  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  albumId?: string | null;

  /** Album by name: picks the album with that name (any case) or creates it; empty = no album. */
  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @MaxLength(80, { message: "O nome do álbum pode ter até 80 caracteres." })
  albumName?: string | null;

  @IsOptional()
  @IsNumber()
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  published?: boolean;
}
