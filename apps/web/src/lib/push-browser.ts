/**
 * Browser side of Web Push, shared by the backoffice («Notificações no dispositivo») and the
 * public site (visitors' notifications). No API calls here: each side talks to its own API.
 */

/**
 * What this browser can do:
 * - unsupported: no service worker / Push API / Notification API;
 * - ios-install: iPhone / iPad Safari outside the home-screen app (push only works there);
 * - no-worker: supported, but the service worker is not registered here (local dev without
 *   NEXT_PUBLIC_ENABLE_SW_DEV=true);
 * - denied: the user blocked notifications for this site;
 * - ready: can subscribe.
 */
export type PushSupport = "unsupported" | "ios-install" | "no-worker" | "denied" | "ready";

export function detectPushSupport(env: {
  hasServiceWorker: boolean;
  hasPushManager: boolean;
  hasNotification: boolean;
  permission: NotificationPermission | null;
  isIos: boolean;
  standalone: boolean;
  hasRegistration: boolean;
}): PushSupport {
  // iOS only exposes Push in a home-screen web app (16.4+).
  if (env.isIos && !env.standalone) return "ios-install";
  if (!env.hasServiceWorker || !env.hasPushManager || !env.hasNotification) return "unsupported";
  if (env.permission === "denied") return "denied";
  if (!env.hasRegistration) return "no-worker";
  return "ready";
}

/** VAPID public key (base64url) → bytes for PushManager.subscribe. */
export function urlBase64ToUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

/** Same key the subscription was made with (keys rotated on the server → subscribe again). */
export function sameApplicationServerKey(sub: PushSubscription, publicKey: string): boolean {
  const current = sub.options?.applicationServerKey;
  if (!current) return true;
  const a = new Uint8Array(current);
  const b = urlBase64ToUint8Array(publicKey);
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

export function isIosDevice(userAgent: string, maxTouchPoints: number): boolean {
  return /iPad|iPhone|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}

export function isStandaloneDisplay(): boolean {
  if (typeof window === "undefined") return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return Boolean(window.matchMedia?.("(display-mode: standalone)").matches || nav.standalone);
}

/** The service worker registration of the app, if any (never registers one here). */
export async function appRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration("/")) ?? null;
}

/**
 * The registration, waiting briefly for it when the page has just loaded: the app registers
 * /sw.js only after the load event, so a click right after a first visit must not fail.
 */
export async function waitForRegistration(timeoutMs = 4000): Promise<ServiceWorkerRegistration | null> {
  const reg = await appRegistration();
  if (reg || typeof navigator === "undefined" || !("serviceWorker" in navigator)) return reg;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), timeoutMs);
  });
  try {
    return await Promise.race([navigator.serviceWorker.ready, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await appRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}

/** What this browser supports right now (read on the client only). */
export async function browserPushSupport(): Promise<PushSupport> {
  const reg = await appRegistration();
  return detectPushSupport({
    hasServiceWorker: "serviceWorker" in navigator,
    hasPushManager: typeof window !== "undefined" && "PushManager" in window,
    hasNotification: typeof Notification !== "undefined",
    permission: typeof Notification !== "undefined" ? Notification.permission : null,
    isIos: isIosDevice(navigator.userAgent, navigator.maxTouchPoints ?? 0),
    standalone: isStandaloneDisplay(),
    hasRegistration: Boolean(reg),
  });
}

/** Why subscribing failed, for the caller to show in its own language. */
export class PushPermissionError extends Error {
  constructor(readonly reason: "no-worker" | "denied" | "dismissed") {
    super(reason);
    this.name = "PushPermissionError";
  }
}

/**
 * Ask for permission (only ever from a click) and return this browser's subscription for
 * `publicKey`, creating it (or replacing one made with an older key) when needed.
 */
export async function subscribeBrowser(publicKey: string): Promise<PushSubscription> {
  const reg = await waitForRegistration();
  if (!reg) throw new PushPermissionError("no-worker");
  const permission = await Notification.requestPermission();
  if (permission === "denied") throw new PushPermissionError("denied");
  if (permission !== "granted") throw new PushPermissionError("dismissed");
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameApplicationServerKey(sub, publicKey)) {
    await sub.unsubscribe();
    sub = null;
  }
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }
  return sub;
}

/** The subscription as the APIs expect it: `{ endpoint, keys: { p256dh, auth } }`. */
export function subscriptionBody(sub: PushSubscription) {
  const json = sub.toJSON();
  return { endpoint: json.endpoint, keys: { p256dh: json.keys?.p256dh, auth: json.keys?.auth } };
}
