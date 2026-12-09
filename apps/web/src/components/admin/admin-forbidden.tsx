import Link from "next/link";

/** Friendly 403 for backoffice routes blocked by the permission matrix. */
export function AdminForbidden() {
  return (
    <div className="mx-auto max-w-lg space-y-4 py-8">
      <h1 className="font-display text-4xl tracking-wide sm:text-5xl">Sem permissão</h1>
      <p className="text-sm text-muted">
        Não tem acesso a esta área. Fale com o administrador do clube.
      </p>
      <Link
        href="/admin"
        className="inline-flex h-11 items-center justify-center rounded-md bg-accent px-5 text-sm font-semibold text-white hover:bg-accent-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        Ir para o Painel
      </Link>
    </div>
  );
}