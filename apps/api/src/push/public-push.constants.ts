/** BullMQ queue for public announcements (one job per published item). */
export const PUBLIC_PUSH_QUEUE = "public-push";

export const PUBLIC_PUSH_JOB = "announce";

/** What a visitor can follow; each one is also a site module that must be on. */
export const PUBLIC_PUSH_TOPICS = ["events", "news", "association"] as const;
export type PublicPushTopic = (typeof PUBLIC_PUSH_TOPICS)[number];

/** Content that announces itself, and the topic (and module) it belongs to. */
export type PublicPushKind = "event" | "news" | "association";

export const TOPIC_OF_KIND: Record<PublicPushKind, PublicPushTopic> = {
  event: "events",
  news: "news",
  association: "association",
};

export type PublicPushJobData = { kind: PublicPushKind; contentId: string };

/**
 * Wait before announcing: an item published by mistake, or with a typo, can still be
 * unpublished or fixed, and the automatic translations have time to arrive. The worker reads
 * the item again when it runs.
 */
export const PUBLIC_PUSH_DELAY_MS = 5 * 60 * 1000;

/**
 * One attempt: the unique delivery row is written before sending, so a retry would find it
 * and send nothing anyway. Temporary failures per browser are only counted.
 *
 * Finished jobs are removed so their id is free again: an item that was unpublished when
 * its job ran can still be announced when it is published later (the delivery row, not the
 * job id, is what prevents a second announcement).
 */
export const PUBLIC_PUSH_JOB_OPTIONS = {
  attempts: 1,
  delay: PUBLIC_PUSH_DELAY_MS,
  removeOnComplete: true,
  removeOnFail: true,
};

/** Subscriptions read per database round trip, and sent in parallel within one. */
export const PUBLIC_PUSH_BATCH = 500;
export const PUBLIC_PUSH_CONCURRENCY = 10;

/** Subscribe / preferences / unsubscribe calls per IP per window. */
export const PUBLIC_PUSH_RATE_LIMIT = { limit: 30, windowMs: 10 * 60 * 1000 } as const;
