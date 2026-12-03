import { ReminderType } from "@vh/database";

export const EMAIL_REMINDERS_QUEUE = "email-reminders";

export type ReminderJobData = {
  type: ReminderType;
  chargeId: string;
  paymentId?: string | null;
};

export const REMINDER_JOB_OPTIONS = {
  attempts: 5,
  backoff: { type: "exponential" as const, delay: 3000 },
  removeOnComplete: 100,
  removeOnFail: 200,
};
