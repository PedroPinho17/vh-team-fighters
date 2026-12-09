import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { UserRole } from "@vh/database";
import { AdminGuard, CurrentUser, type SessionUser } from "../auth/auth.guard";
import { RequirePermission, RequireBackoffice } from "../auth/require-permission.decorator";
import { PermissionGuard } from "../auth/permission.guard";
import {
  CreateNotificationDto,
  NotificationPreviewDto,
  UpdateRecipientStatusDto,
} from "./notifications.dto";
import { NotificationsService } from "./notifications.service";

const actorOf = (user: SessionUser) => ({ id: user.id, role: user.role });

/**
 * «Enviar notificação». Same roles as payments (SUPER_ADMIN / ADMIN; EDITOR and NONE get
 * 403), and the billing modules must be on (checked in the service).
 */
@Controller("api/admin/notifications")
@UseGuards(AdminGuard, PermissionGuard)
@RequirePermission("clube.atletas")
export class NotificationsController {
  constructor(@Inject(NotificationsService) private readonly notifications: NotificationsService) {}

  /** Counts per channel, who is left out, duplicates, sample message. Sends nothing. */
  @Post("preview")
  preview(@Body() dto: NotificationPreviewDto) {
    return this.notifications.preview(dto);
  }

  /** Creates the notification: queues the emails and the WhatsApp list (rate-limited). */
  @Post()
  create(@Body() dto: CreateNotificationDto, @CurrentUser() user: SessionUser) {
    return this.notifications.create(dto, actorOf(user));
  }

  @Get()
  list(@Query("page") page?: string, @Query("limit") limit?: string) {
    return this.notifications.list(Number(page) || 1, Number(limit) || 20);
  }

  @Get(":id")
  detail(@Param("id") id: string) {
    return this.notifications.detail(id);
  }

  @Patch(":id/recipients/:recipientId")
  updateRecipient(
    @Param("id") id: string,
    @Param("recipientId") recipientId: string,
    @Body() dto: UpdateRecipientStatusDto,
    @CurrentUser() user: SessionUser,
  ) {
    return this.notifications.updateRecipientStatus(id, recipientId, dto.status, actorOf(user));
  }
}
