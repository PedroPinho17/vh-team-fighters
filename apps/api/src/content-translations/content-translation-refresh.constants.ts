import type { ContentEntityType } from "@vh/shared";

/** BullMQ queue that retranslates the stale DeepL rows of one entity after a Portuguese save. */
export const CONTENT_TRANSLATION_REFRESH_QUEUE = "content-translation-refresh";

export type ContentTranslationRefreshJob = {
  entityType: ContentEntityType;
  entityId: string;
};

/** Saves in quick succession collapse into one job that reads the latest Portuguese. */
export const REFRESH_DEBOUNCE_MS = 5000;

export const REFRESH_JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: "exponential" as const, delay: 10000 },
  delay: REFRESH_DEBOUNCE_MS,
  removeOnComplete: true,
  removeOnFail: 100,
};

/**
 * BullMQ job ids cannot contain ":", so the (type, id) pair is joined with "-". While a
 * job for the pair is waiting, further saves are ignored (dedupe); once it finished it is
 * removed, so the next save enqueues a new one.
 */
export function refreshJobId(entityType: string, entityId: string): string {
  return `${entityType}-${entityId}`;
}
