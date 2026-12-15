"use client";

import Link from "next/link";
import type { DefinicoesPagamentosState } from "./use-definicoes-pagamentos";

/** Breadcrumb, title and the page message. */
export function SettingsHeader({ screen }: { screen: DefinicoesPagamentosState }) {
  const { msg } = screen;
  return (
    <>
      <div>
        <p className="text-sm text-muted">
          <Link href="/admin/definicoes" className="text-accent-bright underline hover:text-cream">
            Definições
          </Link>
          {" · "}
          Pagamentos
        </p>
        <h1 className="mt-2 font-display text-4xl sm:text-5xl">Pagamentos</h1>
        <p className="mt-2 text-sm text-muted">
          Valores automáticos de inscrição e mensalidades por grupos de modalidades.
        </p>
      </div>

      {msg && <p className="text-sm text-cream/85">{msg}</p>}
    </>
  );
}
