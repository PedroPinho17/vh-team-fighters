"use client";

import dynamic from "next/dynamic";

const PwaInstall = dynamic(
  () => import("@/components/pwa/pwa-install").then((m) => m.PwaInstall),
  { ssr: false },
);

/** Client-only PWA install dialog for the admin layout (opened from «Instalar aplicação»). */
export function PwaInstallLoader() {
  return <PwaInstall />;
}
