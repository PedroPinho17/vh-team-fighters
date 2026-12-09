import { Body, Controller, Get, HttpCode, Inject, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { UserRole } from "@vh/database";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { PushSubscribeDto, PushUnsubscribeDto } from "./push.dto";
import { PushService } from "./push.service";

/**
 * «Notificações no dispositivo» of the signed-in user. Any backoffice role (the same people
 * who can sign in); a subscription always belongs to the session's user, never to an id
 * from the body.
 */
@Controller("api/admin/me/push")
@UseGuards(AdminGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR)
export class PushController {
  constructor(@Inject(PushService) private readonly push: PushService) {}

  /** Is it configured, the VAPID public key, and this user's devices. */
  @Get()
  status(@CurrentUser() user: SessionUser) {
    return this.push.status(user.id);
  }

  @Post("subscribe")
  @HttpCode(200)
  subscribe(@Body() dto: PushSubscribeDto, @CurrentUser() user: SessionUser, @Req() req: Request) {
    const ua = req.headers["user-agent"];
    return this.push.subscribe(user.id, dto, typeof ua === "string" ? ua : null);
  }

  @Post("unsubscribe")
  @HttpCode(200)
  unsubscribe(@Body() dto: PushUnsubscribeDto, @CurrentUser() user: SessionUser) {
    return this.push.unsubscribe(user.id, dto.endpoint);
  }

  /** One test notification to every device of the signed-in user. */
  @Post("test")
  @HttpCode(200)
  test(@CurrentUser() user: SessionUser) {
    return this.push.sendTest(user.id);
  }
}
