import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SponsorPlate, type SponsorPlateHeight } from "@/components/sponsor-plate";
import type { PublicSponsor } from "@/lib/site-content";
import {
  BECOME_SPONSOR_ANCHOR,
  groupSponsorsByTier,
  sortSponsors,
  sponsorLayoutMode,
} from "@/lib/sponsors-public";

export type SponsorStripCopy = {
  /** Small red label above the title («Patrocinadores»). */
  eyebrow: string;
  title: string;
  /** Title when every sponsor shares one tier. */
  flatTitle: string;
  intro: string;
  seeAll: string;
  gold: string;
  bandTitle: string;
  bandText: string;
  bandCta: string;
};

type Props = {
  sponsors: PublicSponsor[];
  copy: SponsorStripCopy;
};

function PlateLink({
  sponsor,
  height,
  badge,
}: {
  sponsor: PublicSponsor;
  height: SponsorPlateHeight;
  badge?: string;
}) {
  const plate = <SponsorPlate sponsor={sponsor} height={height} badge={badge} />;
  if (!sponsor.websiteUrl) return plate;
  return (
    <a
      href={sponsor.websiteUrl}
      target="_blank"
      rel="noopener noreferrer"
      title={sponsor.name}
      className="block rounded-[10px] transition hover:opacity-90"
    >
      {plate}
    </a>
  );
}

const SMALL_GRID = "grid grid-cols-2 gap-3 lg:grid-cols-4";

/**
 * Homepage «Quem nos apoia». With more than one tier: Ouro in big plates (2 per row), the
 * rest in a grid of small plates. All in one tier: one grid of equal plates, no tier labels.
 * Ends with the «A tua empresa pode estar aqui» band. Nothing without active sponsors.
 */
export function SponsorStrip({ sponsors, copy }: Props) {
  if (!sponsors.length) return null;
  const mode = sponsorLayoutMode(sponsors);
  const groups = groupSponsorsByTier(sponsors);
  const gold = groups.find((g) => g.tier === "OURO")?.items ?? [];
  const rest = groups.filter((g) => g.tier !== "OURO").flatMap((g) => g.items);

  return (
    <section className="border-t border-line bg-ink text-cream" data-testid="home-sponsors" data-mode={mode}>
      <div className="mx-auto max-w-6xl px-5 py-16 md:py-20">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent-bright">{copy.eyebrow}</p>
            <h2 className="mt-2 font-display text-5xl tracking-wide text-cream md:text-6xl">
              {mode === "tiers" ? copy.title : copy.flatTitle}
            </h2>
            <p className="mt-3 text-cream/75">{copy.intro}</p>
          </div>
          <Link
            href="/patrocinadores"
            className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold uppercase tracking-widest text-accent-bright hover:text-cream"
          >
            {copy.seeAll}
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
          </Link>
        </div>

        {mode === "tiers" ? (
          <div className="space-y-8">
            {gold.length ? (
              <ul className="grid gap-4 sm:grid-cols-2" data-testid="home-sponsors-gold">
                {gold.map((s) => (
                  <li key={s.id}>
                    <PlateLink sponsor={s} height={120} badge={copy.gold} />
                  </li>
                ))}
              </ul>
            ) : null}
            {rest.length ? (
              <ul className={SMALL_GRID} data-testid="home-sponsors-rest">
                {rest.map((s) => (
                  <li key={s.id}>
                    <PlateLink sponsor={s} height={72} />
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : (
          <ul className={SMALL_GRID} data-testid="home-sponsors-flat">
            {sortSponsors(sponsors).map((s) => (
              <li key={s.id}>
                <PlateLink sponsor={s} height={72} />
              </li>
            ))}
          </ul>
        )}

        <div className="mt-10 flex flex-col gap-4 rounded-xl border border-line bg-panel p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div>
            <p className="font-semibold text-cream">{copy.bandTitle}</p>
            <p className="mt-1 text-sm text-muted">{copy.bandText}</p>
          </div>
          <Link
            href={`/patrocinadores#${BECOME_SPONSOR_ANCHOR}`}
            className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-md border border-line-strong px-5 text-sm font-semibold text-cream transition hover:border-accent"
            data-testid="home-sponsors-become"
          >
            {copy.bandCta}
          </Link>
        </div>
      </div>
    </section>
  );
}
