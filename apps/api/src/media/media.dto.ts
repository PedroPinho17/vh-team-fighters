import { IsIn, IsOptional, IsString } from "class-validator";
import { MEDIA_FOLDERS } from "./media-folders";

export class PresignDto {
  @IsString()
  @IsIn(["image/jpeg", "image/png", "image/webp"], {
    message: "contentType inválido — use image/jpeg, image/png ou image/webp.",
  })
  contentType!: string;

  @IsOptional()
  @IsString()
  @IsIn([...MEDIA_FOLDERS], {
    message: "folder inválido",
  })
  folder?: string;
}
