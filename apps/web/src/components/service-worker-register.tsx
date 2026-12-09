"use client";

import { useEffect, useState } from "react";
import { shouldRegisterServiceWorker } from "@/lib/pwa/install-visibility";

/**
 * Registers /sw.js in production builds (real host) or when NEXT_PUBLIC_ENABLE_SW_DEV=true
 * (the older NEXT_PUBLIC_PWA_DEV=1 still works). A new version waits until the user taps
 * «Atualizar»: only then does the worker take over, and the page reloads once it has.
 */
export function ServiceWorkerRegister() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    const allow = shouldRegisterServiceWorker({
      nodeEnv: process.env.NODE_ENV ?? "development",
      hostname: window.location.hostname,
      pwaDevFlag: process.env.NEXT_PUBLIC_ENABLE_SW_DEV ?? process.env.NEXT_PUBLIC_PWA_DEV,
    });

    if (!allow) {
      void navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => undefined);
      return;
    }

    let cancelled = false;
    let registration: ServiceWorkerRegistration | null = null;

    const offer = (worker: ServiceWorker) => {
      if (cancelled) return;
      setWaiting(worker);
      setDismissed(false);
    };

    const register = () => {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .then((reg) => {
          if (cancelled) return;
          registration = reg;
          if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
          reg.addEventListener("updatefound", () => {
            const worker = reg.installing;
            if (!worker) return;
            worker.addEventListener("statechange", () => {
              // Only an update (a page already controlled) needs the banner; a first
              // install activates on its own.
              if (worker.state === "installed" && navigator.serviceWorker.controller) offer(worker);
            });
          });
        })
        .catch(() => {
          // Offline support is an enhancement.
        });
    };

    // Look for a new version when the app comes back to the foreground.
    const onVisible = () => {
      if (document.visibilityState === "visible") void registration?.update().catch(() => undefined);
    };

    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  function applyUpdate() {
    if (!waiting) return;
    setUpdating(true);
    let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    });
    waiting.postMessage({ type: "SKIP_WAITING" });
  }

  if (!waiting || dismissed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      // Above the floating buttons (install, Dúvidas, Assistente: 44px tall at the bottom edge).
      className="fixed bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+3.75rem)] left-safe right-safe z-[60] mx-auto flex max-w-md items-center justify-between gap-3 rounded-md border border-line bg-ink px-4 py-3 text-sm text-cream shadow-lg shadow-black/40 sm:right-auto sm:mx-0"
    >
      <p>Nova versão disponível</p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setDismissed(true)}
          disabled={updating}
          className="inline-flex min-h-11 items-center justify-center rounded-md px-3 text-cream/80 transition hover:text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:opacity-50"
        >
          Mais tarde
        </button>
        <button
          type="button"
          onClick={applyUpdate}
          disabled={updating}
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md bg-accent px-3 font-semibold text-white transition hover:bg-accent-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:opacity-60"
        >
          {updating ? "A atualizar..." : "Atualizar"}
        </button>
      </div>
    </div>
  );
}
