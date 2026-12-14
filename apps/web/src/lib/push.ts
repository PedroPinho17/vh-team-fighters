import { adminFetch } from "@/lib/admin-api";
import {
  currentSubscription,
  PushPermissionError,
  subscribeBrowser,
  subscriptionBody,
  type PushSupport,
} from "@/lib/push-browser";

// Shared browser helpers, re-exported for the backoffice code that imports them from here.
export {
  appRegistration,
  currentSubscription,
  detectPushSupport,
  isIosDevice,
  isStandaloneDisplay,
  sameApplicationServerKey,
  urlBase64ToUint8Array,
  type PushSupport,
} from "@/lib/push-browser";

/** GET /api/admin/me/push. `enabled: false` = VAPID keys missing: the feature is hidden. */
export type PushStatus = {
  enabled: boolean;
  publicKey: string | null;
  devices: Array<{ id: string; label: string; endpoint: string; createdAt: string; lastUsedAt: string | null }>;
};

export type PushTestResult = { sent: number; failed: number; removed: number; errors: string[] };

export const PUSH_SUPPORT_MESSAGE: Record<Exclude<PushSupport, "ready">, string> = {
  unsupported: "Este navegador não suporta notificações no dispositivo.",
  "ios-install":
    "No iPhone e no iPad, adiciona primeiro a app ao ecrã principal (Partilhar → Adicionar ao ecrã principal) e abre-a a partir do ícone. Depois ativa aqui as notificações.",
  "no-worker":
    "As notificações precisam do service worker, que não está ativo neste ambiente. Em desenvolvimento, define NEXT_PUBLIC_ENABLE_SW_DEV=true.",
  denied:
    "Bloqueaste as notificações para este site. Para as voltar a permitir, abre as definições do site no navegador (ícone junto ao endereço) e autoriza as notificações.",
};

export function fetchPushStatus(): Promise<PushStatus> {
  return adminFetch<PushStatus>("/api/admin/me/push");
}

/**
 * Ask for permission (only ever from a click), subscribe this browser and register it with
 * the API. Returns the new status, or throws with a pt-PT message.
 */
export async function enablePush(publicKey: string): Promise<PushStatus> {
  let sub: PushSubscription;
  try {
    sub = await subscribeBrowser(publicKey);
  } catch (error) {
    if (error instanceof PushPermissionError) {
      if (error.reason === "no-worker") throw new Error(PUSH_SUPPORT_MESSAGE["no-worker"]);
      if (error.reason === "denied") throw new Error(PUSH_SUPPORT_MESSAGE.denied);
      throw new Error("Sem autorização, as notificações ficam desligadas.");
    }
    throw error;
  }
  return adminFetch<PushStatus>("/api/admin/me/push/subscribe", {
    method: "POST",
    body: JSON.stringify(subscriptionBody(sub)),
  });
}

/**
 * Stop the backoffice notifications on this browser: the server forgets it, so nothing more
 * is sent. The browser's own subscription is kept: it is the same one the public site uses
 * for a visitor's notifications, which must not stop because of this switch.
 */
export async function disablePush(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  await adminFetch("/api/admin/me/push/unsubscribe", {
    method: "POST",
    body: JSON.stringify({ endpoint: sub.endpoint }),
  });
}

export function sendTestPush(): Promise<PushTestResult> {
  return adminFetch<PushTestResult>("/api/admin/me/push/test", { method: "POST" });
}
