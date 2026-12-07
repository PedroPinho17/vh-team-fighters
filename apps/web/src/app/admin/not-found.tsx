import Link from "next/link";

export default function AdminNotFound() {
  return (
    <main id="conteudo" className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-ink px-4 py-8 text-center">
      <p className="text-xs uppercase tracking-[0.2em] text-muted">404</p>
      <h1 className="font-display text-5xl tracking-wide text-cream">Página não encontrada</h1>
      <p className="max-w-md text-sm text-muted">
        Esta secção do backoffice não existe ou foi movida.
      </p>
      <Link
        href="/admin"
        className="inline-flex h-11 items-center rounded-md bg-accent px-5 text-sm font-semibold text-white hover:bg-accent-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        Ir para o painel
      </Link>
    </main>
  );
}
