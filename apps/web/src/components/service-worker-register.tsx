"use client";

import { useEffect, useState } from "react";
import { shouldRegisterServiceWorker } from "@/lib/pwa/install-visibility";

/**
 * Registers /sw.js in production (non-local) or when NEXT_PUBLIC_PWA_DEV=1.
 * Shows a small toast when a new worker is waiting.
 */
export function ServiceWorkerRegister() {
  const [updateReady, setUpdateReady] = useState(false);
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    const allow = shouldRegisterServiceWorker({
      nodeEnv: process.env.NODE_ENV ?? "development",
      hostname: window.location.hostname,
      pwaDevFlag: process.env.NEXT_PUBLIC_PWA_DEV,
    });

    if (!allow) {
      void navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => undefined);
      return;
    }

    let cancelled = false;

    const register = () => {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .then((reg) => {
          if (cancelled) return;
          if (reg.waiting) {
            setWaiting(reg.waiting);
            setUpdateReady(true);
          }
          reg.addEventListener("updatefound", () => {
            const worker = reg.installing;
            if (!worker) return;
            worker.addEventListener("statechange", () => {
              if (worker.state === "installed" && navigator.serviceWorker.controller) {
                setWaiting(worker);
                setUpdateReady(true);
              }
            });
          });
        })
        .catch(() => {
          // Offline support is an enhancement.
        });
    };

    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });

    return () => {
      cancelled = true;
    };
  }, []);

  function applyUpdate() {
    waiting?.postMessage({ type: "SKIP_WAITING" });
    setUpdateReady(false);
    window.location.reload();
  }

  if (!updateReady) return null;

  return (
    <div
      role="status"
      // Above the floating buttons (install, Dúvidas, Assistente: 44px tall at the bottom edge).
      className="fixed bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+3.75rem)] left-safe right-safe z-[60] mx-auto flex max-w-md items-center justify-between gap-3 rounded-md border border-line bg-ink px-4 py-3 text-sm text-cream shadow-lg shadow-black/40 sm:right-auto sm:mx-0"
    >
      <p>Nova versão disponível</p>
      <button
        type="button"
        onClick={applyUpdate}
        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md bg-accent px-3 font-semibold text-white transition hover:bg-accent-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
      >
        Atualizar
      </button>
    </div>
  );
}
