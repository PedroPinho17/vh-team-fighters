import type { Metadata } from "next";
import { OfflineRetryButton } from "@/components/offline-retry-button";
import { getRequestLocale } from "@/lib/locale-server";
import { t } from "@/lib/i18n";
import { getBrandConfig } from "@vh/shared";

/**
 * Offline fallback, precached by the service worker (public/sw.js). No API calls
 * and no external assets beyond the local icon, so it still renders with no network.
 */
export async function generateMetadata(): Promise<Metadata> {
  const copy = t(await getRequestLocale()).offline;
  return { title: copy.metaTitle, robots: { index: false, follow: false } };
}

export default async function OfflinePage() {
  const copy = t(await getRequestLocale()).offline;
  return (
    <main
      id="conteudo"
      className="flex min-h-[100svh] items-center justify-center bg-ink px-5 py-16 text-cream"
    >
      <div className="w-full max-w-md text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/icons/icon-192.png"
          alt={getBrandConfig().clubName}
          width={96}
          height={96}
          className="mx-auto h-24 w-24 rounded-lg"
        />
        <span aria-hidden className="mx-auto mt-8 block h-1 w-12 bg-accent" />
        <h1 className="mt-6 font-display text-5xl tracking-wide">{copy.heading}</h1>
        <p className="mt-4 text-base leading-relaxed text-cream/85">{copy.body}</p>
        <OfflineRetryButton label={copy.retry} />
      </div>
    </main>
  );
}
