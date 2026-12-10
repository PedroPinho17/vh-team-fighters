import Link from "next/link";

export default function SiteNotFound() {
  return (
    <div className="mx-auto flex min-h-[50vh] max-w-xl flex-col items-center justify-center px-5 py-20 text-center">
      <p className="text-xs uppercase tracking-widest text-muted">Erro 404</p>
      <h1 className="mt-3 font-display text-4xl text-cream sm:text-5xl">Página não encontrada</h1>
      <p className="mt-4 text-sm text-muted">
        Esta página não existe ou ainda não foi publicada.
      </p>
      <Link
        href="/"
        className="mt-8 inline-flex min-h-11 items-center border border-accent bg-accent px-4 py-2 text-sm uppercase tracking-widest text-white transition hover:bg-accent-bright"
      >
        Voltar ao início
      </Link>
    </div>
  );
}
