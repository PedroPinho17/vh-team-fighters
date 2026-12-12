import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Post,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { can, type PermissionArea } from "@vh/shared";
import { MediaService } from "./media.service";
import { PresignDto } from "./media.dto";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { RequireBackoffice } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import {
  CV_CONTENT_TYPE,
  MEDIA_CONTENT_TYPES,
  PRIVATE_FOLDER_READ_AREAS,
  readablePrivateFolder,
} from "./media-folders";

export const PRIVATE_MEDIA_FORBIDDEN_MESSAGE = "Sem permissão para este ficheiro.";

const IMAGE_TYPES = new Set<string>(MEDIA_CONTENT_TYPES);

/** True when the role may read / upload a private folder (any one of its areas). */
export function canUsePrivateFolder(role: unknown, folder: string): boolean {
  const readable = readablePrivateFolder(folder);
  if (!readable) return false;
  return (PRIVATE_FOLDER_READ_AREAS[readable] as readonly PermissionArea[]).some((area) =>
    can(role, area),
  );
}

@Controller("api/admin/media")
// Every backoffice role uploads images (editors manage content); listed explicitly so the
// route is fail-closed like the rest of /api/admin.
@UseGuards(AdminGuard, PermissionGuard)
@RequireBackoffice()
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  @Post("presign")
  presign(@Body() dto: PresignDto, @CurrentUser() user: SessionUser) {
    const folder = (dto.folder ?? "uploads").trim().replace(/^\/+|\/+$/g, "");
    // Private folders (athlete photos, CVs): only roles that may see them may upload.
    if (readablePrivateFolder(folder) && !canUsePrivateFolder(user.role, folder)) {
      throw new ForbiddenException(PRIVATE_MEDIA_FORBIDDEN_MESSAGE);
    }
    return this.mediaService.createPresignedUpload(
      dto.contentType,
      dto.folder,
      dto.contentLength,
      dto.ownerId,
    );
  }

  /**
   * Athlete photo (`members/…`) or coach CV (`cvs/…`) from the private bucket, for roles
   * that may see them. Not cached by shared caches; images and PDFs only.
   */
  @Get("private/:folder/:name")
  async privateObject(
    @Param("folder") folder: string,
    @Param("name") name: string,
    @CurrentUser() user: SessionUser,
    @Res() res: Response,
  ) {
    if (!readablePrivateFolder(folder)) throw new NotFoundException();
    if (!canUsePrivateFolder(user.role, folder)) {
      throw new ForbiddenException(PRIVATE_MEDIA_FORBIDDEN_MESSAGE);
    }
    const object = await this.mediaService.getPrivateObject(`${folder}/${name}`);
    const type = object?.contentType?.split(";")[0].trim().toLowerCase() ?? "";
    const allowed = folder === "cvs" ? type === CV_CONTENT_TYPE : IMAGE_TYPES.has(type);
    if (!object || !allowed) throw new NotFoundException();
    res.setHeader("Content-Type", type);
    res.setHeader("Content-Length", String(object.body.length));
    res.setHeader("Cache-Control", "private, max-age=300");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Disposition", "inline");
    res.end(object.body);
  }
}
