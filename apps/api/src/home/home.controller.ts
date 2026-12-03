import { Body, Controller, Get, Put, UseGuards } from "@nestjs/common";
import { HomeService } from "./home.service";
import { UpdateHomeDto } from "./home.dto";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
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
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  getAdmin() {
    return this.homeService.getAdmin();
  }

  @Put("api/admin/home")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  update(@Body() dto: UpdateHomeDto) {
    return this.homeService.update(dto);
  }
}
