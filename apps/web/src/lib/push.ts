import { adminFetch } from "@/lib/admin-api";

/** GET /api/admin/me/push. `enabled: false` = VAPID keys missing: the feature is hidden. */
export type PushStatus = {
  enabled: boolean;
  publicKey: string | null;
  devices: Array<{ id: string; label: string; endpoint: string; createdAt: string; lastUsedAt: string | null }>;
};

export type PushTestResult = { sent: number; failed: number; removed: number; errors: string[] };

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

export const PUSH_SUPPORT_MESSAGE: Record<Exclude<PushSupport, "ready">, string> = {
  unsupported: "Este navegador não suporta notificações no dispositivo.",
  "ios-install":
    "No iPhone e no iPad, adiciona primeiro a app ao ecrã principal (Partilhar → Adicionar ao ecrã principal) e abre-a a partir do ícone. Depois ativa aqui as notificações.",
  "no-worker":
    "As notificações precisam do service worker, que não está ativo neste ambiente. Em desenvolvimento, define NEXT_PUBLIC_ENABLE_SW_DEV=true.",
  denied:
    "Bloqueaste as notificações para este site. Para as voltar a permitir, abre as definições do site no navegador (ícone junto ao endereço) e autoriza as notificações.",
};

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

export async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await appRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}

export function fetchPushStatus(): Promise<PushStatus> {
  return adminFetch<PushStatus>("/api/admin/me/push");
}

/**
 * Ask for permission (only ever from a click), subscribe this browser and register it with
 * the API. Returns the new status, or throws with a pt-PT message.
 */
export async function enablePush(publicKey: string): Promise<PushStatus> {
  const reg = await appRegistration();
  if (!reg) throw new Error(PUSH_SUPPORT_MESSAGE["no-worker"]);
  const permission = await Notification.requestPermission();
  if (permission === "denied") throw new Error(PUSH_SUPPORT_MESSAGE.denied);
  if (permission !== "granted") throw new Error("Sem autorização, as notificações ficam desligadas.");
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
  const json = sub.toJSON();
  return adminFetch<PushStatus>("/api/admin/me/push/subscribe", {
    method: "POST",
    body: JSON.stringify({ endpoint: json.endpoint, keys: { p256dh: json.keys?.p256dh, auth: json.keys?.auth } }),
  });
}

/** Stop push on this browser and forget it on the server. */
export async function disablePush(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  const endpoint = sub.endpoint;
  await sub.unsubscribe().catch(() => false);
  await adminFetch("/api/admin/me/push/unsubscribe", { method: "POST", body: JSON.stringify({ endpoint }) });
}

export function sendTestPush(): Promise<PushTestResult> {
  return adminFetch<PushTestResult>("/api/admin/me/push/test", { method: "POST" });
}
