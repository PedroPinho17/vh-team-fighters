import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  UseGuards,
} from "@nestjs/common";
import { PostsService } from "./posts.service";
import { UpsertPostDto } from "./posts.dto";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { UserRole } from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { RequireModule } from "../modules/module.decorator";
import { ModuleFlagGuard } from "../modules/module-flag.guard";

@Controller()
export class PostsController {
  constructor(private readonly postsService: PostsService) {}

  @Get("api/public/posts")
  @UseGuards(ModuleFlagGuard)
  @RequireModule("news")
  listPublic() {
    return this.postsService.listPublic();
  }

  @Get("api/public/posts/:slug")
  @UseGuards(ModuleFlagGuard)
  @RequireModule("news")
  getBySlug(@Param("slug") slug: string) {
    return this.postsService.getBySlug(slug);
  }

  @Get("api/admin/posts")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("news")
  listAdmin() {
    return this.postsService.listAdmin();
  }

  @Get("api/admin/posts/:id")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("news")
  getAdmin(@Param("id") id: string) {
    return this.postsService.getAdmin(id);
  }

  @Post("api/admin/posts")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("news")
  create(@Body() dto: UpsertPostDto) {
    return this.postsService.create(dto);
  }

  @Put("api/admin/posts/:id")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("news")
  update(@Param("id") id: string, @Body() dto: UpsertPostDto) {
    return this.postsService.update(id, dto);
  }

  @Delete("api/admin/posts/:id")
  @UseGuards(AdminGuard, RolesGuard, ModuleFlagGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
  @RequireModule("news")
  remove(@Param("id") id: string) {
    return this.postsService.remove(id);
  }
}
