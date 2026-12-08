"use client";

import { requestPwaInstall } from "@/lib/pwa/install-visibility";
import { useInstallCtaVisible } from "@/lib/pwa/use-install-cta";

type Props = {
  className?: string;
};

/** Footer / menu trigger that opens the branded PWA install dialog. */
export function InstallAppButton({ className }: Props) {
  const visible = useInstallCtaVisible();
  if (!visible) return null;

  return (
    <button
      type="button"
      onClick={() => requestPwaInstall()}
      className={className}
      aria-label="Instalar aplicação"
    >
      Instalar aplicação
    </button>
  );
}
