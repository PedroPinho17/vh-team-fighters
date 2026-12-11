import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Inject,
  OnModuleInit,
  Post,
  Put,
  UseGuards,
} from "@nestjs/common";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireBackoffice } from "../auth/require-permission.decorator";
import { RedisRateLimiter } from "../common/rate-limit";
import { RedisService } from "../redis/redis.service";
import { SmtpTestEmailDto, UpdateSmtpSettingsDto } from "./smtp.dto";
import { SmtpService } from "./smtp.service";

export const SMTP_TEST_RATE_LIMITED =
  "Demasiados emails de teste. Espera um pouco e tenta outra vez.";

@Controller()
export class SmtpController implements OnModuleInit {
  private testLimiter!: RedisRateLimiter;

  constructor(
    @Inject(SmtpService) private readonly smtp: SmtpService,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {}

  onModuleInit() {
    // 5 test emails per Super Admin per 15 minutes.
    this.testLimiter = new RedisRateLimiter(
      this.redis.client,
      5,
      15 * 60 * 1000,
      "rl:smtp-test",
    );
  }

  @Get("api/admin/smtp-settings")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequireBackoffice()
  get(@CurrentUser() user: SessionUser) {
    return this.smtp.getAdminView(user.role);
  }

  @Put("api/admin/smtp-settings")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequireBackoffice()
  update(@Body() dto: UpdateSmtpSettingsDto, @CurrentUser() user: SessionUser) {
    return this.smtp.update(dto, { id: user.id, role: user.role });
  }

  @Post("api/admin/smtp-settings/test")
  @HttpCode(HttpStatus.OK)
  @UseGuards(AdminGuard, PermissionGuard)
  @RequireBackoffice()
  async test(@Body() dto: SmtpTestEmailDto, @CurrentUser() user: SessionUser) {
    if (!(await this.testLimiter.allow(user.id))) {
      throw new HttpException(SMTP_TEST_RATE_LIMITED, HttpStatus.TOO_MANY_REQUESTS);
    }
    return this.smtp.sendTestEmail(
      { id: user.id, role: user.role, email: user.email, name: user.name },
      dto,
    );
  }
}
