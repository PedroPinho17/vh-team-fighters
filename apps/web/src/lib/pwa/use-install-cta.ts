"use client";

import { useCallback, useEffect, useState } from "react";
import {
  isIosSafari,
  isStandaloneDisplay,
  shouldShowInstallCta,
} from "@/lib/pwa/install-visibility";

function readStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const displayModeStandalone =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(display-mode: standalone)").matches;
  const navigatorStandalone = Boolean(
    (window.navigator as Navigator & { standalone?: boolean }).standalone,
  );
  return isStandaloneDisplay({ displayModeStandalone, navigatorStandalone });
}

/** Visibility for «Instalar aplicação» entry points (sidebar, footer, mobile menu). */
export function useInstallCtaVisible(): boolean {
  const [visible, setVisible] = useState(false);

  const refresh = useCallback(() => {
    if (typeof window === "undefined") return;
    const ios = isIosSafari(navigator.userAgent, navigator.maxTouchPoints || 0);
    const installed = readStandalone();
    setVisible(
      shouldShowInstallCta({
        standalone: installed,
        installAvailable: Boolean(window.__vhDeferredPwaPrompt),
        iosSafari: ios,
      }),
    );
  }, []);

  useEffect(() => {
    refresh();
    const onInstalled = () => setVisible(false);
    window.addEventListener("vh:pwa-prompt-ready", refresh);
    window.addEventListener("appinstalled", onInstalled);
    const mq =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(display-mode: standalone)")
        : null;
    const onMq = () => refresh();
    mq?.addEventListener?.("change", onMq);
    return () => {
      window.removeEventListener("vh:pwa-prompt-ready", refresh);
      window.removeEventListener("appinstalled", onInstalled);
      mq?.removeEventListener?.("change", onMq);
    };
  }, [refresh]);

  return visible;
}
