import { Body, Controller, Post, UseGuards } from "@nestjs/common";
import { MediaService } from "./media.service";
import { PresignDto } from "./media.dto";
import { UserRole } from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";

@Controller("api/admin/media")
// Every backoffice role uploads images (editors manage content); listed explicitly so the
// route is fail-closed like the rest of /api/admin.
@UseGuards(AdminGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  @Post("presign")
  presign(@Body() dto: PresignDto) {
    return this.mediaService.createPresignedUpload(dto.contentType, dto.folder, dto.contentLength);
  }
}
