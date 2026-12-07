"use client";

import dynamic from "next/dynamic";

const PwaInstall = dynamic(
  () => import("@/components/pwa/pwa-install").then((m) => m.PwaInstall),
  { ssr: false },
);

/** Client-only PWA install shell for the public site layout. */
export function PwaInstallLoader() {
  return <PwaInstall />;
}
