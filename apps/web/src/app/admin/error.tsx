"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main id="conteudo" className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-ink px-4 py-8 text-center">
      <p className="text-xs uppercase tracking-[0.2em] text-muted">Erro</p>
      <h1 className="font-display text-5xl tracking-wide text-cream">Erro no backoffice</h1>
      <p className="max-w-md text-sm text-muted">
        Ocorreu um problema ao carregar esta página. A tua sessão pode ter expirado.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button type="button" onClick={reset}>
          Tentar novamente
        </Button>
        <Link
          href="/admin/login"
          className="inline-flex h-11 items-center rounded-md border border-line-strong px-5 text-sm font-semibold text-cream hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          Ir para o início de sessão
        </Link>
      </div>
    </main>
  );
}
