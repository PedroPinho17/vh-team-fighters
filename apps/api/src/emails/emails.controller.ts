import { Body, Controller, Delete, Get, Inject, Param, Post, Put, UseGuards } from "@nestjs/common";
import { UserRole } from "@vh/database";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { RequirePermission, RequireBackoffice } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import { EmailsService } from "./emails.service";

const actorOf = (user: SessionUser) => ({ id: user.id, email: user.email });

/** Sample template used to preview / test the «Aparência» tab. */
const LAYOUT_SAMPLE_KEY = "payment_before_due";

/**
 * «Emails»: edit every email the app sends and the shared club look. Same roles as the
 * other club settings with money and personal data (SUPER_ADMIN / ADMIN); EDITOR and NONE
 * get 403. Bodies are untyped on purpose: validation is the shared email validator.
 */
@Controller("api/admin/emails")
@UseGuards(AdminGuard, PermissionGuard)
@RequirePermission("sistema.emails")
export class EmailsController {
  constructor(@Inject(EmailsService) private readonly emails: EmailsService) {}

  @Get("templates")
  list() {
    return this.emails.list();
  }

  @Get("templates/:key")
  get(@Param("key") key: string) {
    return this.emails.get(key);
  }

  @Put("templates/:key")
  save(@Param("key") key: string, @Body() body: unknown, @CurrentUser() user: SessionUser) {
    return this.emails.save(key, body, actorOf(user));
  }

  /** «Repor original». */
  @Delete("templates/:key")
  reset(@Param("key") key: string) {
    return this.emails.reset(key);
  }

  /** Sample render: body { content?, layout? } (drafts on screen). Sends nothing. */
  @Post("templates/:key/preview")
  preview(@Param("key") key: string, @Body() body: unknown) {
    return this.emails.preview(key, body);
  }

  /** «Enviar teste para mim»: only to the signed-in admin, rate-limited. */
  @Post("templates/:key/test")
  test(@Param("key") key: string, @Body() body: unknown, @CurrentUser() user: SessionUser) {
    return this.emails.sendTest(key, body, actorOf(user));
  }

  @Get("layout")
  layout() {
    return this.emails.layoutView();
  }

  @Put("layout")
  saveLayout(@Body() body: unknown, @CurrentUser() user: SessionUser) {
    return this.emails.saveLayout(body, actorOf(user));
  }

  @Delete("layout")
  resetLayout() {
    return this.emails.resetLayout();
  }

  /** Body { layout } (draft): a sample email with that look. */
  @Post("layout/preview")
  previewLayout(@Body() body: unknown) {
    return this.emails.preview(LAYOUT_SAMPLE_KEY, { layout: (body as { layout?: unknown } | null)?.layout });
  }

  @Post("layout/test")
  testLayout(@Body() body: unknown, @CurrentUser() user: SessionUser) {
    return this.emails.sendTest(
      LAYOUT_SAMPLE_KEY,
      { layout: (body as { layout?: unknown } | null)?.layout },
      actorOf(user),
    );
  }
}
