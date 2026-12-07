"use client";

import { requestPwaInstall } from "@/lib/pwa/install-visibility";

type Props = {
  className?: string;
};

/** Footer / menu trigger that opens the branded PWA install dialog. */
export function InstallAppButton({ className }: Props) {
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
