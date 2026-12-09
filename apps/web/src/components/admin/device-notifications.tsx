"use client";

import { useCallback, useEffect, useState } from "react";
import { plural } from "@vh/shared";
import { toastSuccess } from "@/lib/admin-dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  appRegistration,
  currentSubscription,
  detectPushSupport,
  disablePush,
  enablePush,
  fetchPushStatus,
  isIosDevice,
  isStandaloneDisplay,
  PUSH_SUPPORT_MESSAGE,
  sendTestPush,
  type PushStatus,
  type PushSupport,
} from "@/lib/push";

type State = {
  status: PushStatus;
  support: PushSupport;
  /** This browser has a subscription that the server knows. */
  on: boolean;
};

/**
 * «Notificações no dispositivo» (profile). Hidden when the server has no VAPID keys.
 * Permission is only requested when the toggle is switched on, never on page load.
 */
export function DeviceNotifications({ className }: { className?: string }) {
  const [state, setState] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    const status = await fetchPushStatus();
    if (!status.enabled) {
      setState({ status, support: "unsupported", on: false });
      return;
    }
    const reg = await appRegistration().catch(() => null);
    const support = detectPushSupport({
      hasServiceWorker: typeof navigator !== "undefined" && "serviceWorker" in navigator,
      hasPushManager: typeof window !== "undefined" && "PushManager" in window,
      hasNotification: typeof window !== "undefined" && "Notification" in window,
      permission: typeof Notification !== "undefined" ? Notification.permission : null,
      isIos: isIosDevice(navigator.userAgent, navigator.maxTouchPoints || 0),
      standalone: isStandaloneDisplay(),
      hasRegistration: Boolean(reg),
    });
    const sub = support === "ready" ? await currentSubscription().catch(() => null) : null;
    const on = Boolean(sub && status.devices.some((d) => d.endpoint === sub.endpoint));
    setState({ status, support, on });
  }, []);

  useEffect(() => {
    refresh().catch(() => setState(null));
  }, [refresh]);

  if (!state?.status.enabled) return null;

  const { status, support, on } = state;
  const blocked = support !== "ready";
  const otherDevices = status.devices.length - (on ? 1 : 0);

  async function toggle() {
    setBusy(true);
    setError("");
    try {
      if (on) {
        await disablePush();
        void toastSuccess("Notificações desligadas neste dispositivo.", { link: false });
      } else {
        await enablePush(status.publicKey ?? "");
        void toastSuccess("Notificações ativas neste dispositivo.", { link: false });
      }
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível mudar as notificações.");
      await refresh().catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    setError("");
    try {
      const res = await sendTestPush();
      if (res.sent > 0) {
        void toastSuccess(`Notificação de teste enviada para ${plural(res.sent, "dispositivo", "dispositivos")}.`, {
          link: false,
        });
      } else {
        setError("Nenhum dispositivo recebeu o teste. Desliga e volta a ligar as notificações.");
      }
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível enviar o teste.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className={cn("space-y-4 rounded-md border border-line bg-panel p-5 text-cream", className)}
      aria-labelledby="perfil-push"
    >
      <h2 id="perfil-push" className="font-display text-2xl">
        Notificações no dispositivo
      </h2>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 space-y-1 text-sm">
          <p id="perfil-push-desc" className="text-muted">
            Recebe neste dispositivo os avisos enviados pela app, mesmo com o separador fechado. Ao ligar, o
            navegador pede autorização; podes desligar a qualquer momento. As notificações só mostram o texto do
            aviso e abrem o backoffice.
          </p>
          {otherDevices > 0 && (
            <p className="text-xs text-muted">
              Também ativas noutros {plural(otherDevices, "dispositivo", "dispositivos")}.
            </p>
          )}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Notificações no dispositivo"
          aria-describedby={`perfil-push-desc${blocked ? " perfil-push-blocked" : ""}`}
          disabled={busy || (blocked && !on)}
          onClick={() => void toggle()}
          className={cn(
            "relative mt-1 h-7 w-12 shrink-0 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ink",
            on ? "bg-accent" : "bg-white/15",
            (busy || (blocked && !on)) && "cursor-not-allowed opacity-60",
          )}
        >
          <span
            aria-hidden
            className={cn("absolute top-0.5 h-6 w-6 rounded-full bg-field shadow transition", on ? "left-[1.35rem]" : "left-0.5")}
          />
        </button>
      </div>

      {blocked && (
        <p id="perfil-push-blocked" className="rounded-md border border-amber-400/40 bg-amber-500/10 p-3 text-sm text-amber-100">
          {PUSH_SUPPORT_MESSAGE[support as Exclude<PushSupport, "ready">]}
        </p>
      )}
      {error && (
        <p className="text-sm text-red-300" role="alert">
          {error}
        </p>
      )}
      {on && (
        <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => void test()}>
          {busy ? "A enviar..." : "Enviar teste"}
        </Button>
      )}
    </section>
  );
}
