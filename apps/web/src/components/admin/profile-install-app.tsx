"use client";

import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requestPwaInstall } from "@/lib/pwa/install-visibility";
import { useInstallCtaVisible } from "@/lib/pwa/use-install-cta";

/** «Instalar aplicação» (moved here from the sidebar): only while the browser offers it. */
export function ProfileInstallApp({ className }: { className?: string }) {
  const visible = useInstallCtaVisible();
  if (!visible) return null;
  return (
    <section className={className} aria-labelledby="perfil-aplicacao">
      <h2 id="perfil-aplicacao" className="font-display text-2xl">
        Aplicação
      </h2>
      <p className="text-sm text-muted">
        Instala o backoffice neste dispositivo para o abrires como uma aplicação, sem a barra do navegador.
      </p>
      <Button type="button" variant="secondary" onClick={() => requestPwaInstall()}>
        <Download className="h-4 w-4" aria-hidden />
        Instalar aplicação
      </Button>
    </section>
  );
}
