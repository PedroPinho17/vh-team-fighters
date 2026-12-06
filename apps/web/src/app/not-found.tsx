import Link from "next/link";

export default function NotFound() {
  return (
    <main id="conteudo" className="flex min-h-[70vh] flex-col items-center justify-center gap-4 px-4 text-center">
      <p className="text-xs uppercase tracking-[0.2em] text-muted">404</p>
      <h1 className="font-display text-5xl tracking-wide text-cream md:text-6xl">Página não encontrada</h1>
      <p className="max-w-md text-sm text-muted">
        O endereço pode ter mudado ou a página já não existe.
      </p>
      <Link
        href="/"
        className="inline-flex h-11 items-center rounded-md bg-accent px-5 text-sm font-semibold text-white hover:bg-accent-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        Ir para a página inicial
      </Link>
    </main>
  );
}
