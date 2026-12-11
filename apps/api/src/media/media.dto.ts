import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from "class-validator";
import {
  CV_MAX_BYTES,
  MEDIA_FOLDERS,
  MEDIA_SIZE_MESSAGE,
  PRESIGN_CONTENT_TYPES,
  PRESIGN_CONTENT_TYPE_MESSAGE,
} from "./media-folders";

export class PresignDto {
  @IsString()
  @IsIn([...PRESIGN_CONTENT_TYPES], { message: PRESIGN_CONTENT_TYPE_MESSAGE })
  contentType!: string;

  /** Exact file size in bytes; signed into the upload URL so S3 rejects any other size. */
  @IsInt({ message: MEDIA_SIZE_MESSAGE })
  @Min(1, { message: MEDIA_SIZE_MESSAGE })
  @Max(CV_MAX_BYTES, { message: MEDIA_SIZE_MESSAGE })
  contentLength!: number;

  @IsOptional()
  @IsString()
  @IsIn([...MEDIA_FOLDERS], {
    message: "folder inválido",
  })
  folder?: string;

  /**
   * Required when `folder` is `cvs`: the Person id that owns the upload.
   * Keys become `cvs/{ownerId}_{uuid}.pdf` so confirm cannot bind another person's file.
   */
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  ownerId?: string;
}
