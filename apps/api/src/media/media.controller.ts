import { Body, Controller, Post, UseGuards } from "@nestjs/common";
import { MediaService } from "./media.service";
import { PresignDto } from "./media.dto";
import { AdminGuard } from "../auth/auth.guard";
import { RequireBackoffice } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";

@Controller("api/admin/media")
// Every backoffice role uploads images (editors manage content); listed explicitly so the
// route is fail-closed like the rest of /api/admin.
@UseGuards(AdminGuard, PermissionGuard)
@RequireBackoffice()
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  @Post("presign")
  presign(@Body() dto: PresignDto) {
    return this.mediaService.createPresignedUpload(
      dto.contentType,
      dto.folder,
      dto.contentLength,
      dto.ownerId,
    );
  }
}
