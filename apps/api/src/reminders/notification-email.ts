import type { Logger } from "@nestjs/common";
import type { Repository } from "typeorm";
import {
  NotificationRecipient,
  NotificationRecipientChannel,
  NotificationRecipientStatus,
} from "@vh/database";
import type { ModulesService } from "../modules/modules.service";
import { createMailTransport, mailFrom } from "./mail";
import { escapeHtml } from "./reminder-email";

/** Plain text → simple HTML: one paragraph per blank-line block, line breaks kept. */
export function notificationEmailHtml(body: string): string {
  const paragraphs = body
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => `<p>${escapeHtml(block).replace(/\n/g, "<br>")}</p>`);
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#111;line-height:1.5">${paragraphs.join("")}</div>`;
}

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
  const row = await recipients.findOneBy({ id: recipientId });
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
    await createMailTransport().sendMail({
      from: mailFrom(),
      to: row.destination,
      subject: row.renderedSubject ?? "",
      text: row.renderedBody,
      html: notificationEmailHtml(row.renderedBody),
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
