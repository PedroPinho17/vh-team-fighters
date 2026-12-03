import { Body, Controller, Get, Put, UseGuards } from "@nestjs/common";
import { ContactService } from "./contact.service";
import { UpdateContactDto } from "./contact.dto";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { UserRole } from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";

@Controller()
export class ContactController {
  constructor(private readonly contactService: ContactService) {}

  @Get("api/public/contact")
  getPublic() {
    return this.contactService.getPublic();
  }

  @Get("api/admin/contact")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  getAdmin() {
    return this.contactService.getAdmin();
  }

  @Put("api/admin/contact")
  @UseGuards(AdminGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  update(@Body() dto: UpdateContactDto) {
    return this.contactService.update(dto);
  }
}
