import { Body, Controller, Get, HttpCode, Inject, Post, Req } from "@nestjs/common";
import { clientIp } from "../common/rate-limit";
import { PublicPushEndpointDto, PublicPushSubscribeDto } from "./public-push.dto";
import { PublicPushService } from "./public-push.service";

/**
 * Notifications for site visitors (no account). The browser's push endpoint identifies the
 * subscription, so it travels in POST bodies only, never in a URL. Rate-limited per IP.
 */
@Controller("api/public/push")
export class PublicPushController {
  constructor(@Inject(PublicPushService) private readonly push: PublicPushService) {}

  /** Is it on, the VAPID public key, and the topics on offer (their modules are on). */
  @Get()
  status() {
    return this.push.status();
  }

  /** This browser's topics, or `subscribed: false`. */
  @Post("preferences")
  @HttpCode(200)
  preferences(@Body() dto: PublicPushEndpointDto, @Req() req: Parameters<typeof clientIp>[0]) {
    return this.push.preferences(dto.endpoint, clientIp(req));
  }

  /** Subscribe or change topics (all off = forget this browser). */
  @Post("subscribe")
  @HttpCode(200)
  subscribe(@Body() dto: PublicPushSubscribeDto, @Req() req: Parameters<typeof clientIp>[0]) {
    return this.push.subscribe(dto, clientIp(req));
  }

  @Post("unsubscribe")
  @HttpCode(200)
  unsubscribe(@Body() dto: PublicPushEndpointDto, @Req() req: Parameters<typeof clientIp>[0]) {
    return this.push.unsubscribe(dto.endpoint, clientIp(req));
  }
}
