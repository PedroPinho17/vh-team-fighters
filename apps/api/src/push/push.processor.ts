import { Inject, Logger } from "@nestjs/common";
import { Processor, WorkerHost } from "@nestjs/bullmq";
import { InjectRepository } from "@nestjs/typeorm";
import type { Job } from "bullmq";
import { Repository } from "typeorm";
import {
  NotificationRecipient,
  NotificationRecipientChannel,
  NotificationRecipientStatus,
} from "@vh/database";
import { PUSH_QUEUE, type PushNotificationJobData } from "./push.constants";
import { PushService } from "./push.service";
import { getBrandConfig } from "@vh/shared";

const NO_DEVICE = "Sem dispositivo com notificações ativas.";

/**
 * «Notificação na app»: one job per NotificationRecipient (channel PUSH). The recipient's
 * destination is the email that linked the athlete to a signed-in user; the devices are
 * looked up at send time, so a device removed meanwhile is simply not used.
 */
@Processor(PUSH_QUEUE)
export class PushNotificationsProcessor extends WorkerHost {
  private readonly logger = new Logger(PushNotificationsProcessor.name);

  constructor(
    @InjectRepository(NotificationRecipient) private readonly recipients: Repository<NotificationRecipient>,
    @Inject(PushService) private readonly push: PushService,
  ) {
    super();
  }

  async process(job: Job<PushNotificationJobData>): Promise<void> {
    const row = await this.recipients.findOneBy({ id: job.data.recipientId });
    if (!row || row.channel !== NotificationRecipientChannel.PUSH) return;
    if (row.status !== NotificationRecipientStatus.QUEUED && row.status !== NotificationRecipientStatus.FAILED) return;

    const fail = (error: string) =>
      this.recipients.update({ id: row.id }, { status: NotificationRecipientStatus.FAILED, error: error.slice(0, 1000) });

    if (!this.push.isEnabled()) {
      await fail("As notificações no dispositivo foram desligadas antes de esta sair.");
      return;
    }
    const email = row.destination?.trim().toLowerCase();
    const users = email ? ((await this.push.usersWithDevicesByEmail([email])).get(email) ?? []) : [];
    if (!users.length) {
      await fail(NO_DEVICE);
      return;
    }

    const result = await this.push.sendToUsers(users, {
      title: row.renderedSubject?.trim() || getBrandConfig().clubName,
      body: row.renderedBody,
      url: "/admin",
      tag: `vh-notification-${row.notificationId}`,
    });

    if (result.sent > 0) {
      await this.recipients.update(
        { id: row.id },
        { status: NotificationRecipientStatus.SENT, error: null, sentAt: new Date() },
      );
      return;
    }
    if (result.failed === 0) {
      // Every device was gone (404 / 410) and has been removed.
      await fail(NO_DEVICE);
      return;
    }
    const error = `Falha no envio (${result.errors.join(", ")}).`;
    await fail(error);
    // Temporary push-service problem: let BullMQ retry until the last attempt.
    const lastAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
    if (!lastAttempt) throw new Error(error);
    this.logger.warn(`Push recipient ${row.id} failed after ${job.attemptsMade + 1} attempts: ${error}`);
  }
}
