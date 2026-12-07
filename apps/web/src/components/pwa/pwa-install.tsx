"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import {
  PWA_DISMISS_KEY,
  PWA_INSTALL_EVENT,
  isDismissedRecently,
  isIosSafari,
  isStandaloneDisplay,
  shouldAutoOpenInstall,
  shouldShowInstallCta,
} from "@/lib/pwa/install-visibility";

type BeforeInstallPromptEventLike = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type PwaInstallElement = HTMLElement & {
  externalPromptEvent: BeforeInstallPromptEventLike | null;
  showDialog: (forced?: boolean) => void;
  hideDialog: () => void;
  isInstallAvailable: boolean;
  isUnderStandaloneMode: boolean;
  disableScreenshots: boolean;
  manualApple: boolean;
  manualChrome: boolean;
  useLocalStorage: boolean;
  styles: Record<string, string>;
};

declare global {
  interface Window {
    __vhDeferredPwaPrompt?: BeforeInstallPromptEventLike | null;
  }
}

const INSTALL_DESCRIPTION =
  "Instala a app no teu dispositivo para veres horários, novidades e contactos com um toque.";

const THEME_STYLES: Record<string, string> = {
  "--pi-background": "#0d0f12",
  "--pi-background-secondary": "#161a20",
  "--pi-color": "#f3efe6",
  "--pi-color-secondary": "rgba(243, 239, 230, 0.7)",
  "--pi-button-background": "#e11d2e",
  "--pi-button-color": "#ffffff",
  "--pi-border": "rgba(243, 239, 230, 0.12)",
};

function readStandalone(): boolean {
  const displayModeStandalone =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(display-mode: standalone)").matches;
  const navigatorStandalone = Boolean(
    (window.navigator as Navigator & { standalone?: boolean }).standalone,
  );
  return isStandaloneDisplay({ displayModeStandalone, navigatorStandalone });
}

function markDismissed() {
  try {
    localStorage.setItem(PWA_DISMISS_KEY, new Date().toISOString());
  } catch {
    // private mode / blocked storage
  }
}

function readDismissedRecently(now = Date.now()): boolean {
  try {
    return isDismissedRecently(localStorage.getItem(PWA_DISMISS_KEY), now);
  } catch {
    return false;
  }
}

/**
 * Branded install dialog (@khmyznikov/pwa-install) + floating CTA.
 * Only mounted on the public site layout.
 */
export function PwaInstall() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<PwaInstallElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const autoOpened = useRef(false);
  const [ready, setReady] = useState(false);
  const [showCta, setShowCta] = useState(false);
  const [standalone, setStandalone] = useState(false);

  const refreshCta = useCallback(() => {
    const el = hostRef.current;
    const ios = isIosSafari(navigator.userAgent, navigator.maxTouchPoints || 0);
    const installed = readStandalone() || Boolean(el?.isUnderStandaloneMode);
    setStandalone(installed);
    setShowCta(
      shouldShowInstallCta({
        standalone: installed,
        installAvailable: Boolean(el?.isInstallAvailable) || Boolean(window.__vhDeferredPwaPrompt),
        iosSafari: ios,
      }),
    );
  }, []);

  const openDialog = useCallback((fromEl?: HTMLElement | null) => {
    const el = hostRef.current;
    if (!el) return;
    openerRef.current = fromEl ?? (document.activeElement as HTMLElement | null);
    const deferred = window.__vhDeferredPwaPrompt ?? null;
    if (deferred) el.externalPromptEvent = deferred;
    el.showDialog(true);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let el: PwaInstallElement | null = null;
    let originalHide: (() => void) | null = null;

    void import("@khmyznikov/pwa-install").then(() => {
      if (cancelled || !mountRef.current) return;

      el = document.createElement("pwa-install") as PwaInstallElement;
      el.setAttribute("manifest-url", "/manifest.webmanifest");
      el.setAttribute("name", "VH Team Fighters");
      el.setAttribute("description", INSTALL_DESCRIPTION);
      el.setAttribute("install-description", INSTALL_DESCRIPTION);
      el.setAttribute("icon", "/icons/icon-192.png");
      el.disableScreenshots = true;
      el.manualApple = true;
      el.manualChrome = true;
      el.useLocalStorage = false;
      el.styles = THEME_STYLES;

      const deferred = window.__vhDeferredPwaPrompt ?? null;
      if (deferred) el.externalPromptEvent = deferred;

      originalHide = el.hideDialog.bind(el);
      el.hideDialog = () => {
        markDismissed();
        originalHide?.();
        refreshCta();
        openerRef.current?.focus?.();
      };

      const onAvailable = () => refreshCta();
      const onUserChoice = (event: Event) => {
        const detail = (event as CustomEvent<{ outcome?: string }>).detail;
        if (detail?.outcome === "dismissed") markDismissed();
        refreshCta();
        openerRef.current?.focus?.();
      };
      const onInstalled = () => {
        setShowCta(false);
        setStandalone(true);
      };
      const onPromptReady = () => {
        if (el && window.__vhDeferredPwaPrompt) {
          el.externalPromptEvent = window.__vhDeferredPwaPrompt;
        }
        refreshCta();
      };

      el.addEventListener("pwa-install-available-event", onAvailable);
      el.addEventListener("pwa-user-choice-result-event", onUserChoice);
      el.addEventListener("pwa-install-success-event", onInstalled);
      window.addEventListener("appinstalled", onInstalled);
      window.addEventListener("vh:pwa-prompt-ready", onPromptReady);

      mountRef.current.appendChild(el);
      hostRef.current = el;
      setReady(true);
      refreshCta();

      const onExternalOpen = () => openDialog(document.activeElement as HTMLElement | null);
      window.addEventListener(PWA_INSTALL_EVENT, onExternalOpen);

      (el as PwaInstallElement & { __cleanup?: () => void }).__cleanup = () => {
        if (el && originalHide) el.hideDialog = originalHide;
        el?.removeEventListener("pwa-install-available-event", onAvailable);
        el?.removeEventListener("pwa-user-choice-result-event", onUserChoice);
        el?.removeEventListener("pwa-install-success-event", onInstalled);
        window.removeEventListener("appinstalled", onInstalled);
        window.removeEventListener("vh:pwa-prompt-ready", onPromptReady);
        window.removeEventListener(PWA_INSTALL_EVENT, onExternalOpen);
        el?.remove();
      };
    });

    return () => {
      cancelled = true;
      const current = hostRef.current as (PwaInstallElement & { __cleanup?: () => void }) | null;
      current?.__cleanup?.();
      hostRef.current = null;
    };
  }, [openDialog, refreshCta]);

  // Auto-open once: ~4s or first scroll, public pages only.
  useEffect(() => {
    if (!ready || autoOpened.current) return;

    const tryOpen = () => {
      if (autoOpened.current) return;
      const path = window.location.pathname;
      const installed = readStandalone();
      if (
        !shouldAutoOpenInstall({
          pathname: path,
          standalone: installed,
          dismissedRecently: readDismissedRecently(),
        })
      ) {
        return;
      }
      autoOpened.current = true;
      openDialog(null);
      cleanup();
    };

    const onScroll = () => tryOpen();
    const timer = window.setTimeout(tryOpen, 4000);
    window.addEventListener("scroll", onScroll, { passive: true, once: true });

    function cleanup() {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
    }

    return cleanup;
  }, [ready, openDialog]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      hostRef.current?.hideDialog?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (standalone) return <div ref={mountRef} className="hidden" aria-hidden />;

  return (
    <>
      <div ref={mountRef} className="contents" />
      {showCta ? (
        <button
          type="button"
          aria-label="Instalar aplicação"
          title="Instalar aplicação"
          onClick={(e) => openDialog(e.currentTarget)}
          // Bottom-left, opposite the "Dúvidas" button (bottom-right); never wider than half the screen.
          className="fixed bottom-safe left-safe z-40 inline-flex min-h-11 max-w-[calc(50vw-1rem)] items-center justify-center gap-2 rounded-md border border-line bg-ink px-3 text-sm font-medium text-cream shadow-lg shadow-black/40 transition hover:border-accent hover:bg-panel focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 sm:max-w-none"
        >
          <Download className="h-4 w-4 shrink-0 text-accent-bright" aria-hidden />
          <span className="truncate sm:hidden">Instalar</span>
          <span className="hidden sm:inline">Instalar aplicação</span>
        </button>
      ) : null}
    </>
  );
}

export { requestPwaInstall } from "@/lib/pwa/install-visibility";
