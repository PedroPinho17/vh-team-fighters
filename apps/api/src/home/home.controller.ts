import { Body, Controller, Get, Put, UseGuards } from "@nestjs/common";
import { HomeService } from "./home.service";
import { UpdateHomeDto } from "./home.dto";
import { RequirePermission, RequireBackoffice } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import { UserRole } from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";

@Controller()
export class HomeController {
  constructor(private readonly homeService: HomeService) {}

  @Get("api/public/home")
  getPublic() {
    return this.homeService.getPublic();
  }

  @Get("api/admin/home")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.home")
  getAdmin() {
    return this.homeService.getAdmin();
  }

  @Put("api/admin/home")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequirePermission("site.home")
  update(@Body() dto: UpdateHomeDto) {
    return this.homeService.update(dto);
  }
}
