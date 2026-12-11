import Link from "next/link";
import type { PublicLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { ClubPillarIconView } from "@/lib/club-pillar-icons";
import { resolveClubPillarIcon } from "@vh/shared";

export type HomeClubPillarInput = {
  icon?: string | null;
  title?: string | null;
  text?: string | null;
};

type Props = {
  locale: PublicLocale;
  intro: string;
  /** Link to /historia (history module on). */
  showHistoryLink: boolean;
  heading?: string | null;
  linkLabel?: string | null;
  pillars?: readonly [HomeClubPillarInput, HomeClubPillarInput, HomeClubPillarInput] | null;
};

type ResolvedPillar = {
  icon: string;
  title: string;
  body: string;
};

function resolvePillars(
  locale: PublicLocale,
  pillars: Props["pillars"],
): ResolvedPillar[] {
  const copy = t(locale).home;
  const defaults: ResolvedPillar[] = [
    {
      icon: resolveClubPillarIcon(null, 0),
      title: copy.pillarTechniqueTitle,
      body: copy.pillarTechniqueBody,
    },
    {
      icon: resolveClubPillarIcon(null, 1),
      title: copy.pillarFitnessTitle,
      body: copy.pillarFitnessBody,
    },
    {
      icon: resolveClubPillarIcon(null, 2),
      title: copy.pillarMindsetTitle,
      body: copy.pillarMindsetBody,
    },
  ];

  return defaults.map((fallback, index) => {
    const saved = pillars?.[index];
    return {
      icon: resolveClubPillarIcon(saved?.icon, index),
      title: saved?.title?.trim() || fallback.title,
      body: saved?.text?.trim() || fallback.body,
    };
  });
}

/** Club intro + three pillars (CMS fields with UI_COPY fallback). */
export function HomeClubSection({
  locale,
  intro,
  showHistoryLink,
  heading,
  linkLabel,
  pillars: savedPillars,
}: Props) {
  const copy = t(locale);
  const sectionHeading = heading?.trim() || copy.home.club;
  const historyLinkLabel = linkLabel?.trim() || copy.home.clubLink;
  const pillars = resolvePillars(locale, savedPillars);

  return (
    <section className="border-b border-line bg-ink text-cream">
      <div className="mx-auto max-w-[1200px] px-6 py-16 md:py-24">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start lg:gap-16">
          <div className="max-w-xl">
            <span aria-hidden className="mb-4 block h-1 w-12 bg-accent" />
            <h2 className="font-display text-5xl tracking-wide md:text-6xl">{sectionHeading}</h2>
            <p className="mt-6 text-lg leading-relaxed text-cream/85 md:text-xl">{intro}</p>
            {showHistoryLink ? (
              <Link
                href="/historia"
                className="mt-6 inline-flex min-h-11 items-center text-sm uppercase tracking-widest text-accent-bright hover:text-cream"
              >
                {historyLinkLabel}
                <span aria-hidden className="ml-2">
                  →
                </span>
              </Link>
            ) : null}
          </div>

          <ul className="grid gap-4 sm:grid-cols-3" data-testid="home-club-pillars">
            {pillars.map((pillar, index) => (
              <li
                key={`${index}-${pillar.title}`}
                className="rounded-xl border border-line bg-panel p-5"
                data-testid="home-club-pillar"
              >
                <ClubPillarIconView
                  name={pillar.icon}
                  slotIndex={index}
                  className="h-6 w-6 text-accent-bright"
                />
                <h3 className="mt-4 font-display text-xl tracking-wide text-cream">{pillar.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{pillar.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
