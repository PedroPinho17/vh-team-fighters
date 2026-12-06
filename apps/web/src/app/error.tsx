"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function GlobalError({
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
    <main id="conteudo" className="flex min-h-[70vh] flex-col items-center justify-center gap-4 px-4 text-center">
      <p className="text-xs uppercase tracking-[0.2em] text-muted">Erro</p>
      <h1 className="font-display text-5xl tracking-wide text-cream md:text-6xl">Algo correu mal</h1>
      <p className="max-w-md text-sm text-muted">
        Não foi possível mostrar esta página. Podes tentar outra vez ou voltar ao início.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button type="button" onClick={reset}>
          Tentar novamente
        </Button>
        <Link
          href="/"
          className="inline-flex h-11 items-center rounded-md border border-line-strong px-5 text-sm font-semibold text-cream hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          Página inicial
        </Link>
      </div>
    </main>
  );
}
