import type { Logger } from "@nestjs/common";
import type { Repository } from "typeorm";
import {
  NotificationRecipient,
  NotificationRecipientChannel,
  NotificationRecipientStatus,
} from "@vh/database";
import type { ModulesService } from "../modules/modules.service";
import { createMailTransport, mailFrom, mailRecipient } from "./mail";
import { renderRequiredEmail } from "../emails/email-registry";

/**
 * Deliver one NotificationRecipient email (BullMQ job). QUEUED/FAILED → SENT, or FAILED
 * with the error and a rethrow so BullMQ retries with the reminders' backoff. A row that is
 * already SENT is never sent again (retries after a delivered email are no-ops).
 */
export async function sendNotificationEmail(
  recipientId: string,
  recipients: Repository<NotificationRecipient>,
  modules: Pick<ModulesService, "isEnabled">,
  logger: Pick<Logger, "warn" | "error">,
): Promise<void> {
  const row = await recipients.findOne({
    where: { id: recipientId },
    relations: { member: true },
  });
  if (!row || row.channel !== NotificationRecipientChannel.EMAIL) return;
  if (
    row.status !== NotificationRecipientStatus.QUEUED &&
    row.status !== NotificationRecipientStatus.FAILED
  ) {
    return;
  }
  if (!row.destination) return;

  if (!(await modules.isEnabled("email_reminders"))) {
    await recipients.update(
      { id: row.id },
      {
        status: NotificationRecipientStatus.FAILED,
        error: "O envio de emails foi desativado antes de este email sair.",
      },
    );
    return;
  }

  try {
    // The admin's subject and message, unchanged, inside the club layout (Emails › Notificação).
    const email = await renderRequiredEmail("notification", {
      assunto: row.renderedSubject ?? "",
      mensagem: row.renderedBody,
    });
    const transport = await createMailTransport();
    await transport.sendMail({
      from: await mailFrom(),
      to: mailRecipient(row.destination, row.member?.fullName),
      subject: email.subject,
      text: email.text,
      html: email.html,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logger.warn(`Notification email ${row.id} failed: ${message}`);
    await recipients.update(
      { id: row.id },
      { status: NotificationRecipientStatus.FAILED, error: message.slice(0, 1000) },
    );
    throw error;
  }

  // Delivered: record it, never fail the job from here (a retry would send it twice).
  try {
    await recipients.update(
      { id: row.id },
      { status: NotificationRecipientStatus.SENT, error: null, sentAt: new Date() },
    );
  } catch (error) {
    logger.error(
      `Notification email ${row.id} was SENT but its status could not be saved (not retrying): ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}
