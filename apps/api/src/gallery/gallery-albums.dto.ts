import { IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";

export const GALLERY_ALBUM_NAME_MAX = 80;

export class CreateGalleryAlbumDto {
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
