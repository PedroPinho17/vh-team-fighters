/** BullMQ queue for «Notificação na app» (one job per NotificationRecipient with channel PUSH). */
export const PUSH_QUEUE = "push-notifications";

export const PUSH_NOTIFICATION_JOB = "notification-push";

export type PushNotificationJobData = { recipientId: string };

export const PUSH_JOB_OPTIONS = {
  attempts: 4,
  backoff: { type: "exponential" as const, delay: 5000 },
  removeOnComplete: 100,
  removeOnFail: 200,
};

/** Devices kept per user; past this the least recently used one is dropped. */
export const MAX_DEVICES_PER_USER = 10;

/** «Enviar teste» per user per window (each one wakes every device of that user). */
export const PUSH_TEST_RATE_LIMIT = { limit: 5, windowMs: 10 * 60 * 1000 } as const;

/** What the service worker shows. Short: lock screens cut long text. */
export type PushPayload = {
  title: string;
  body: string;
  /** Same-origin path opened on click. */
  url: string;
  /** Replaces an older notification with the same tag on the device. */
  tag?: string;
  /** BCP 47 language of the text (the service worker defaults to pt-PT). */
  lang?: string;
};

export const PUSH_BODY_MAX = 240;
export const PUSH_TITLE_MAX = 80;
