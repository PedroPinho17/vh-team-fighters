import { Body, Controller, Post, UseGuards } from "@nestjs/common";
import { MediaService } from "./media.service";
import { PresignDto } from "./media.dto";
import { UserRole } from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { HomeService } from "../home/home.service";
import { HOME_BRANDING_MEDIA_FOLDERS } from "../common/cache-keys";

@Controller("api/admin/media")
// Every backoffice role uploads images (editors manage content); listed explicitly so the
// route is fail-closed like the rest of /api/admin.
@UseGuards(AdminGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
export class MediaController {
  constructor(
    private readonly mediaService: MediaService,
    private readonly homeService: HomeService,
  ) {}

  @Post("presign")
  async presign(@Body() dto: PresignDto) {
    const result = await this.mediaService.createPresignedUpload(
      dto.contentType,
      dto.folder,
      dto.contentLength,
    );
    // Branding/home uploads replace assets that the public home cache may still reference.
    if (dto.folder && HOME_BRANDING_MEDIA_FOLDERS.has(dto.folder)) {
      await this.homeService.invalidatePublicCache();
    }
    return result;
  }
}
