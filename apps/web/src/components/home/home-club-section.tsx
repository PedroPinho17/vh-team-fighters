import Link from "next/link";
import type { PublicLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";

type Props = {
  locale: PublicLocale;
  intro: string;
  /** Link to /historia (history module on). */
  showHistoryLink: boolean;
};

export function HomeClubSection({ locale, intro, showHistoryLink }: Props) {
  const copy = t(locale);
  return (
    <section className="bg-ink text-cream">
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-16 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] md:items-end md:py-24">
        <div>
          <span aria-hidden className="mb-4 block h-1 w-12 bg-accent" />
          <h2 className="font-display text-5xl tracking-wide md:text-6xl">{copy.home.club}</h2>
        </div>
        <div>
          <p className="text-lg leading-relaxed text-cream/85">{intro}</p>
          {showHistoryLink && (
            <Link
              href="/historia"
              className="mt-6 inline-flex min-h-11 items-center text-sm uppercase tracking-widest text-accent-bright hover:text-cream"
            >
              {copy.home.clubLink}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
