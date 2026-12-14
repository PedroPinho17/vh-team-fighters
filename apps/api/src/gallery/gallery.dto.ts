import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from "class-validator";
import { VIDEO_KEY_INVALID_MESSAGE } from "../media/media-folders";

export class UpsertGalleryDto {
  @IsString()
  imageKey!: string;

  /** Gallery video (`gallery/<uuid>.mp4|webm` from presign); null = a photo. imageKey is its cover. */
  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @Matches(/^gallery\/[A-Za-z0-9-]+\.(mp4|webm)$/, { message: VIDEO_KEY_INVALID_MESSAGE })
  videoKey?: string | null;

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
