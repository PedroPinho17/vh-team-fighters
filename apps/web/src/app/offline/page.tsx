import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Sem ligação",
  robots: { index: false, follow: false },
};

/**
 * Offline fallback, precached by the service worker (public/sw.js). Static and
 * self-contained: no API calls, so it renders with no network at all.
 */
export default function OfflinePage() {
  return (
    <main
      id="conteudo"
      className="flex min-h-[100svh] items-center justify-center bg-ink px-5 py-16 text-cream"
    >
      <div className="w-full max-w-md text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/icons/icon-192.png"
          alt="VH Team Fighters"
          width={96}
          height={96}
          className="mx-auto h-24 w-24 rounded-lg"
        />
        <span aria-hidden className="mx-auto mt-8 block h-1 w-12 bg-accent" />
        <h1 className="mt-6 font-display text-5xl tracking-wide">Sem ligação à internet</h1>
        <p className="mt-4 text-base leading-relaxed text-cream/85">
          Não foi possível carregar esta página. Verifica a tua ligação e tenta novamente.
        </p>
        <p className="mt-2 text-sm text-muted">
          Os horários e contactos voltam a estar disponíveis assim que estiveres online.
        </p>
        <Link
          href="/"
          className="mt-8 inline-flex h-12 items-center justify-center rounded-md bg-accent px-6 font-semibold text-white transition hover:bg-accent-strong"
        >
          Tentar novamente
        </Link>
      </div>
    </main>
  );
}
