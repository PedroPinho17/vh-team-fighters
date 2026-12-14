import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";
import { GALLERY_ALBUM_CATEGORIES, type GalleryAlbumCategory } from "@vh/shared";

export const GALLERY_ALBUM_NAME_MAX = 80;
export const GALLERY_ALBUM_CATEGORY_INVALID = "Escolhe uma categoria da lista.";

export class CreateGalleryAlbumDto {
  /** One of GALLERY_ALBUM_CATEGORIES; null = no category. */
  @IsOptional()
  @IsIn(GALLERY_ALBUM_CATEGORIES, { message: GALLERY_ALBUM_CATEGORY_INVALID })
  category?: GalleryAlbumCategory | null;

  @IsString({ message: "Escreve o nome do álbum." })
  @IsNotEmpty({ message: "Escreve o nome do álbum." })
  @MaxLength(GALLERY_ALBUM_NAME_MAX, { message: "O nome do álbum pode ter até 80 caracteres." })
  name!: string;

  @IsOptional()
  @IsInt({ message: "Indica uma ordem inteira igual ou superior a zero." })
  @Min(0, { message: "Indica uma ordem inteira igual ou superior a zero." })
  @Max(2_147_483_647, { message: "Indica uma ordem inteira igual ou superior a zero." })
  sortOrder?: number;
}

export class UpdateGalleryAlbumDto {
  /** One of GALLERY_ALBUM_CATEGORIES; null = no category. */
  @IsOptional()
  @IsIn(GALLERY_ALBUM_CATEGORIES, { message: GALLERY_ALBUM_CATEGORY_INVALID })
  category?: GalleryAlbumCategory | null;

  /** Photo of this album used as cover; null = the first photo. */
  @IsOptional()
  @IsString({ message: "Escolhe uma foto deste álbum para capa." })
  @MaxLength(64, { message: "Escolhe uma foto deste álbum para capa." })
  coverItemId?: string | null;

  @IsOptional()
  @IsString({ message: "Escreve o nome do álbum." })
  @IsNotEmpty({ message: "Escreve o nome do álbum." })
  @MaxLength(GALLERY_ALBUM_NAME_MAX, { message: "O nome do álbum pode ter até 80 caracteres." })
  name?: string;

  @IsOptional()
  @IsInt({ message: "Indica uma ordem inteira igual ou superior a zero." })
  @Min(0, { message: "Indica uma ordem inteira igual ou superior a zero." })
  @Max(2_147_483_647, { message: "Indica uma ordem inteira igual ou superior a zero." })
  sortOrder?: number;
}
