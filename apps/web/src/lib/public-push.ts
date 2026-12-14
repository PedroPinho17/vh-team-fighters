import type { PublicLocale } from "@/lib/locale";
import { currentSubscription, subscribeBrowser, subscriptionBody } from "@/lib/push-browser";

export const PUBLIC_PUSH_TOPICS = ["events", "news", "association"] as const;
export type PublicPushTopic = (typeof PUBLIC_PUSH_TOPICS)[number];
export type PublicPushTopics = Record<PublicPushTopic, boolean>;

/** GET /api/public/push. `enabled: false` = not configured (or no topic module on): hide it. */
export type PublicPushStatus = {
  enabled: boolean;
  publicKey: string | null;
  /** Topics on offer (their module is on). */
  topics: PublicPushTopics;
};

export type PublicPushPreferences =
  | { subscribed: false }
  | { subscribed: true; topics: PublicPushTopics; locale: string };

export const NO_TOPICS: PublicPushTopics = { events: false, news: false, association: false };

/** Thrown with the API status, so the UI picks a message in the visitor's language. */
export class PublicPushApiError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
    this.name = "PublicPushApiError";
  }
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new PublicPushApiError(res.status);
  return (await res.json()) as T;
}

/** Topics the visitor can choose, intersected with what is on offer. */
export function offeredTopics(choice: PublicPushTopics, offered: PublicPushTopics): PublicPushTopics {
  return {
    events: choice.events && offered.events,
    news: choice.news && offered.news,
    association: choice.association && offered.association,
  };
}

export function anyTopic(topics: PublicPushTopics): boolean {
  return topics.events || topics.news || topics.association;
}

/**
 * What the server has for this browser. No subscription in the browser means nothing to ask
 * (and no permission prompt: this never subscribes).
 */
export async function readPublicPushPreferences(): Promise<PublicPushPreferences> {
  const sub = await currentSubscription();
  if (!sub) return { subscribed: false };
  return post<PublicPushPreferences>("/api/public/push/preferences", { endpoint: sub.endpoint });
}

/**
 * Save the visitor's topics: asks for permission (only ever from a click), subscribes the
 * browser if needed and stores the choice. All topics off forgets the browser on the server.
 */
export async function savePublicPushPreferences(
  publicKey: string,
  topics: PublicPushTopics,
  locale: PublicLocale,
): Promise<PublicPushPreferences> {
  const sub = await subscribeBrowser(publicKey);
  return post<PublicPushPreferences>("/api/public/push/subscribe", {
    subscription: subscriptionBody(sub),
    topics,
    locale,
  });
}

/**
 * Turn the public notifications off. Only the server forgets this browser: its subscription
 * may also serve the backoffice «Notificações no dispositivo», which must keep working.
 */
export async function disablePublicPush(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  await post("/api/public/push/unsubscribe", { endpoint: sub.endpoint });
}

/** Remembered on this browser so the header bell can show it is on without asking the API. */
export const PUBLIC_PUSH_ON_KEY = "vh_public_push_on";
/** Fired on window when this browser's notifications are turned on or off. */
export const PUBLIC_PUSH_CHANGE_EVENT = "vh-public-push-change";

export function rememberPublicPushOn(on: boolean): void {
  try {
    if (on) window.localStorage.setItem(PUBLIC_PUSH_ON_KEY, "1");
    else window.localStorage.removeItem(PUBLIC_PUSH_ON_KEY);
    window.dispatchEvent(new Event(PUBLIC_PUSH_CHANGE_EVENT));
  } catch {
    // Private mode / storage blocked: the bell just shows no dot.
  }
}

export function publicPushRememberedOn(): boolean {
  try {
    return window.localStorage.getItem(PUBLIC_PUSH_ON_KEY) === "1";
  } catch {
    return false;
  }
}
