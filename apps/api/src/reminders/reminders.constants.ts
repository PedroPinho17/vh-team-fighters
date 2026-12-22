import { ReminderType } from "@vh/database";

export const EMAIL_REMINDERS_QUEUE = "email-reminders";

/** Daily run of the payment reminders (same work as «Enviar lembretes» in the back office). */
export const REMINDERS_DAILY_JOB = "reminders-daily";
export const REMINDERS_SCHEDULER_ID = "reminders-daily-cron";
/** Default «Hora de envio automático» (HH:MM, Lisbon) and its cron; BillingSettings can move it. */
export const REMINDERS_DEFAULT_SEND_TIME = "09:00";
export const REMINDERS_CRON = "0 9 * * *";
export const REMINDERS_TZ = "Europe/Lisbon";

export type ReminderJobData = {
  type: ReminderType;
  chargeId: string;
  paymentId?: string | null;
  /** Lump-sum receipt spanning several payment rows. */
  paymentIds?: string[];
  grouped?: boolean;
};

/** Job name of one «Enviar notificação» email (one job per recipient, same queue). */
export const NOTIFICATION_EMAIL_JOB = "notification";

export type NotificationEmailJobData = { recipientId: string };

export const REMINDER_JOB_OPTIONS = {
  attempts: 5,
  backoff: { type: "exponential" as const, delay: 3000 },
  removeOnComplete: 100,
  removeOnFail: 200,
};

/** «Enviar teste para mim» in «Emails»: already rendered, always to the signed-in admin. */
export const EMAIL_TEST_JOB = "email-test";

export type EmailTestJobData = {
  to: string;
  /** Display name of the signed-in admin (optional; older jobs omit it). */
  name?: string | null;
  subject: string;
  html: string;
  text: string;
};
