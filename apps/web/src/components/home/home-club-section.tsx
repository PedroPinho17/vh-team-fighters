import Link from "next/link";
import type { PublicLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";

type Props = {
  locale: PublicLocale;
  intro: string;
  /** Link to /historia (history module on). */
  showHistoryLink: boolean;
};

/** Phase 1: club intro only — icon benefit cards wait for Phase 2 fields. */
export function HomeClubSection({ locale, intro, showHistoryLink }: Props) {
  const copy = t(locale);
  return (
    <section className="border-b border-line bg-ink text-cream">
      <div className="mx-auto max-w-[1200px] px-6 py-16 md:py-24">
        <div className="max-w-3xl">
          <span aria-hidden className="mb-4 block h-1 w-12 bg-accent" />
          <h2 className="font-display text-5xl tracking-wide md:text-6xl">{copy.home.club}</h2>
          <p className="mt-6 text-lg leading-relaxed text-cream/85 md:text-xl">{intro}</p>
          {showHistoryLink ? (
            <Link
              href="/historia"
              className="mt-6 inline-flex min-h-11 items-center text-sm uppercase tracking-widest text-accent-bright hover:text-cream"
            >
              {copy.home.clubLink}
              <span aria-hidden className="ml-2">
                →
              </span>
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  );
}
