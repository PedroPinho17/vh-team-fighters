import { Crosshair, Shield, Sparkles } from "lucide-react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import type { PublicLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";

type Props = {
  locale: PublicLocale;
  intro: string;
  /** Link to /historia (history module on). */
  showHistoryLink: boolean;
};

type Pillar = {
  icon: LucideIcon;
  title: string;
  body: string;
};

/** Club intro + three fixed pillars (copy in UI_COPY — no CMS fields yet). */
export function HomeClubSection({ locale, intro, showHistoryLink }: Props) {
  const copy = t(locale);
  const pillars: Pillar[] = [
    {
      icon: Crosshair,
      title: copy.home.pillarTechniqueTitle,
      body: copy.home.pillarTechniqueBody,
    },
    {
      icon: Sparkles,
      title: copy.home.pillarFitnessTitle,
      body: copy.home.pillarFitnessBody,
    },
    {
      icon: Shield,
      title: copy.home.pillarMindsetTitle,
      body: copy.home.pillarMindsetBody,
    },
  ];

  return (
    <section className="border-b border-line bg-ink text-cream">
      <div className="mx-auto max-w-[1200px] px-6 py-16 md:py-24">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start lg:gap-16">
          <div className="max-w-xl">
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

          <ul className="grid gap-4 sm:grid-cols-3" data-testid="home-club-pillars">
            {pillars.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <li
                  key={pillar.title}
                  className="rounded-xl border border-line bg-panel p-5"
                  data-testid="home-club-pillar"
                >
                  <Icon className="h-6 w-6 text-accent-bright" aria-hidden strokeWidth={1.75} />
                  <h3 className="mt-4 font-display text-xl tracking-wide text-cream">{pillar.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{pillar.body}</p>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
