"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDialogFocus } from "@/hooks/use-dialog-focus";
import {
  PWA_INSTALL_EVENT,
  installPlatform,
  isStandaloneDisplay,
  type InstallPlatform,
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

const STRONG = "font-semibold text-cream";

/** Steps for each browser, when it cannot install with one click. */
function InstallSteps({ platform }: { platform: Exclude<InstallPlatform, "prompt"> }) {
  const list = "mt-4 list-decimal space-y-2 pl-5 text-sm text-cream/85";
  switch (platform) {
    case "ios-safari":
      return (
        <ol className={list} data-install-steps="ios-safari">
          <li>
            Toca em <strong className={STRONG}>Partilhar</strong> (o quadrado com uma seta para cima, na barra do
            Safari).
          </li>
          <li>
            Escolhe <strong className={STRONG}>Adicionar ao ecrã principal</strong>.
          </li>
          <li>
            Confirma com <strong className={STRONG}>Adicionar</strong>.
          </li>
        </ol>
      );
    case "ios-other":
      return (
        <ol className={list} data-install-steps="ios-other">
          <li>
            No iPhone e no iPad só o <strong className={STRONG}>Safari</strong> instala aplicações: abre este
            endereço (<strong className={STRONG}>/admin</strong>) no Safari.
          </li>
          <li>
            Toca em <strong className={STRONG}>Partilhar</strong> e escolhe{" "}
            <strong className={STRONG}>Adicionar ao ecrã principal</strong>.
          </li>
        </ol>
      );
    case "chromium":
      return (
        <ol className={list} data-install-steps="chromium">
          <li>
            Clica no <strong className={STRONG}>ícone de instalação</strong> à direita da barra de endereços.
          </li>
          <li>
            Se não aparecer, abre o menu do browser (os três pontos) e escolhe{" "}
            <strong className={STRONG}>Instalar aplicação</strong> ou{" "}
            <strong className={STRONG}>Transmitir, guardar e partilhar → Instalar página como aplicação</strong>.
          </li>
        </ol>
      );
    case "mac-safari":
      return (
        <ol className={list} data-install-steps="mac-safari">
          <li>
            No menu <strong className={STRONG}>Ficheiro</strong>, escolhe{" "}
            <strong className={STRONG}>Adicionar à Dock</strong>.
          </li>
          <li>
            Confirma com <strong className={STRONG}>Adicionar</strong>.
          </li>
        </ol>
      );
    case "firefox":
      return (
        <p className="mt-4 text-sm text-cream/85" data-install-steps="firefox">
          O Firefox no computador não instala aplicações. Abre este endereço no Chrome, no Edge ou no Safari e
          instala a partir daí; no Android, usa o menu do Firefox e escolhe{" "}
          <strong className={STRONG}>Instalar</strong>.
        </p>
      );
    default:
      return (
        <p className="mt-4 text-sm text-cream/85" data-install-steps="other">
          Abre o menu do browser e escolhe <strong className={STRONG}>Instalar aplicação</strong> ou{" "}
          <strong className={STRONG}>Adicionar ao ecrã principal</strong>, se existir.
        </p>
      );
  }
}

export function PwaInstallDialog({
  platform,
  onClose,
}: {
  platform: InstallPlatform;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [busy, setBusy] = useState(false);
  useDialogFocus(dialogRef, onClose);

  const canPrompt = Boolean(typeof window !== "undefined" && window.__vhDeferredPwaPrompt);
  // One click only where the browser offered it (never on iOS, which has no such prompt).
  const oneClick = canPrompt && platform !== "ios-safari" && platform !== "ios-other";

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

          {oneClick ? (
            <p className="mt-4 text-sm text-cream/85" data-install-steps="prompt">
              Carrega em <strong className={STRONG}>Instalar</strong> e confirma no browser.
            </p>
          ) : (
            <InstallSteps platform={platform === "prompt" ? "other" : platform} />
          )}

          <div className="mt-6 flex flex-wrap-reverse gap-2 sm:justify-end">
            <Button type="button" variant="outline" onClick={onClose}>
              Fechar
            </Button>
            {oneClick ? (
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
 * Custom pt-PT install dialog: one click where beforeinstallprompt fired (Chrome, Edge,
 * Android), else steps for the browser in use (iOS Safari, iOS in another browser, desktop
 * Chrome / Edge, Safari on the Mac, Firefox). No floating CTA, no auto-open.
 */
export function PwaInstall() {
  const [open, setOpen] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const [platform, setPlatform] = useState<InstallPlatform>("other");
  const onClose = useCallback(() => setOpen(false), []);

  useEffect(() => {
    setStandalone(readStandalone());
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
      setPlatform(
        installPlatform(navigator.userAgent, navigator.maxTouchPoints || 0, Boolean(window.__vhDeferredPwaPrompt)),
      );
      setOpen(true);
    };
    window.addEventListener(PWA_INSTALL_EVENT, onExternalOpen);
    return () => window.removeEventListener(PWA_INSTALL_EVENT, onExternalOpen);
  }, []);

  if (standalone || !open) return null;
  return <PwaInstallDialog platform={platform} onClose={onClose} />;
}

export { requestPwaInstall } from "@/lib/pwa/install-visibility";
