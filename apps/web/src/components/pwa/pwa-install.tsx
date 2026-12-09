"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDialogFocus } from "@/hooks/use-dialog-focus";
import {
  PWA_INSTALL_EVENT,
  isIosSafari,
  isStandaloneDisplay,
} from "@/lib/pwa/install-visibility";

type BeforeInstallPromptEventLike = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

declare global {
  interface Window {
    __vhDeferredPwaPrompt?: BeforeInstallPromptEventLike | null;
  }
}

function readStandalone(): boolean {
  const displayModeStandalone =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(display-mode: standalone)").matches;
  const navigatorStandalone = Boolean(
    (window.navigator as Navigator & { standalone?: boolean }).standalone,
  );
  return isStandaloneDisplay({ displayModeStandalone, navigatorStandalone });
}

function PwaInstallDialog({
  ios,
  onClose,
}: {
  ios: boolean;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [busy, setBusy] = useState(false);
  useDialogFocus(dialogRef, onClose);

  const canPrompt = Boolean(typeof window !== "undefined" && window.__vhDeferredPwaPrompt);

  async function runChromiumInstall() {
    const deferred = window.__vhDeferredPwaPrompt ?? null;
    if (!deferred) return;
    setBusy(true);
    try {
      await deferred.prompt();
      const choice = await deferred.userChoice;
      if (choice.outcome === "accepted") {
        window.__vhDeferredPwaPrompt = null;
        onClose();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/60 sm:items-center sm:p-4">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Fechar diálogo"
        className="absolute inset-0 cursor-default"
        onClick={onClose}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative z-10 flex h-dvh w-full flex-col bg-panel text-cream shadow-xl sm:h-auto sm:max-h-[90dvh] sm:max-w-md sm:rounded-md sm:border sm:border-line"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line pb-2 pl-safe pr-safe-tight pt-safe sm:border-b-0 sm:px-5 sm:pb-0 sm:pt-4">
          <h2 id={titleId} className="min-w-0 break-words font-display text-2xl leading-tight sm:text-3xl">
            Instalar aplicação
          </h2>
          <button
            type="button"
            aria-label="Fechar"
            title="Fechar"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted hover:bg-white/5 hover:text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            onClick={onClose}
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-safe pb-safe pt-4 sm:px-5 sm:pb-5">
          <p className="text-sm text-cream/80">
            Instala a área de administração no teu dispositivo para abrires atletas, pagamentos e notificações com um toque.
          </p>

          {ios ? (
            <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-cream/85">
              <li>
                Toca em <strong className="font-semibold text-cream">Partilhar</strong> (ícone de
                quadrado com seta para cima no Safari).
              </li>
              <li>
                Escolhe{" "}
                <strong className="font-semibold text-cream">Adicionar ao ecrã principal</strong>.
              </li>
              <li>Confirma com «Adicionar».</li>
            </ol>
          ) : canPrompt ? (
            <p className="mt-4 text-sm text-muted">
              O browser vai pedir confirmação para instalar a VH Team Fighters.
            </p>
          ) : (
            <p className="mt-4 text-sm text-muted">
              Neste browser a instalação automática não está disponível. Usa o menu do browser para
              «Instalar aplicação» ou «Adicionar ao ecrã principal», se existir.
            </p>
          )}

          <div className="mt-6 flex flex-wrap-reverse gap-2 sm:justify-end">
            <Button type="button" variant="outline" onClick={onClose}>
              Fechar
            </Button>
            {!ios && canPrompt ? (
              <Button type="button" disabled={busy} onClick={() => void runChromiumInstall()}>
                {busy ? "A instalar…" : "Instalar"}
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Custom pt-PT install dialog: Chromium via beforeinstallprompt, iOS Safari via
 * Share → Adicionar ao ecrã principal. No floating CTA, no auto-open.
 */
export function PwaInstall() {
  const [open, setOpen] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const [ios, setIos] = useState(false);
  const onClose = useCallback(() => setOpen(false), []);

  useEffect(() => {
    setStandalone(readStandalone());
    setIos(isIosSafari(navigator.userAgent, navigator.maxTouchPoints || 0));
    const onInstalled = () => {
      setStandalone(true);
      setOpen(false);
    };
    window.addEventListener("appinstalled", onInstalled);
    return () => window.removeEventListener("appinstalled", onInstalled);
  }, []);

  useEffect(() => {
    const onExternalOpen = () => {
      if (readStandalone()) return;
      setIos(isIosSafari(navigator.userAgent, navigator.maxTouchPoints || 0));
      setOpen(true);
    };
    window.addEventListener(PWA_INSTALL_EVENT, onExternalOpen);
    return () => window.removeEventListener(PWA_INSTALL_EVENT, onExternalOpen);
  }, []);

  if (standalone || !open) return null;
  return <PwaInstallDialog ios={ios} onClose={onClose} />;
}

export { requestPwaInstall } from "@/lib/pwa/install-visibility";
