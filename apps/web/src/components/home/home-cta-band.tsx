import Link from "next/link";
import type { PublicLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";

type Props = {
  locale: PublicLocale;
  waDigits?: string | null;
  phone?: string | null;
};

/** Full-width accent CTA before FAQ / contact. */
export function HomeCtaBand({ locale, waDigits, phone }: Props) {
  const copy = t(locale);
  const waHref = waDigits ? `https://wa.me/${waDigits}` : null;
  const phoneLabel = phone?.trim() || null;

  return (
    <section className="bg-accent text-white" data-testid="home-cta-band">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-6 py-12 md:flex-row md:items-center md:justify-between md:py-14">
        <h2 className="max-w-xl font-display text-4xl tracking-wide md:text-5xl">
          {copy.home.freeClassBandTitle}
        </h2>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/contactos"
            className="inline-flex min-h-12 items-center rounded-md bg-ink px-6 font-semibold text-cream transition hover:bg-ink/90"
          >
            {copy.home.freeClassBandCta}
          </Link>
          {waHref ? (
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 items-center rounded-md border border-white/70 px-6 font-semibold text-white transition hover:bg-white/10"
            >
              {phoneLabel ? `${copy.home.whatsapp} ${phoneLabel}` : copy.home.whatsapp}
            </a>
          ) : null}
        </div>
      </div>
    </section>
  );
}
