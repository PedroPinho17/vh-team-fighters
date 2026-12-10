import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { PublicLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils";
import {
  displayPersonModalities,
  homePersonSnippet,
} from "@/lib/people-public";
import { PersonPhoto } from "@/components/person-photo";
import type { HomePerson } from "./types";

type Props = {
  locale: PublicLocale;
  coaches: HomePerson[];
  fighters: HomePerson[];
  /** CMS title for the fighters block (page "home.team") — unused in unified Phase 1 grid. */
  fightersTitle?: string | null;
  fightersSubtitle?: string | null;
  /** Paths present in the public menu — hide "see all" when the target is hidden. */
  publicNavPaths?: ReadonlySet<string>;
  clubName?: string | null;
};

function pathInNav(paths: ReadonlySet<string> | undefined, href: string): boolean {
  return paths ? paths.has(href) : true;
}

function roleBadge(
  role: string,
  copy: ReturnType<typeof t>,
  founderName?: string | null,
  personName?: string,
): { label: string; accent: boolean } {
  const isCoach = role === "COACH";
  if (isCoach) {
    const founder = founderName?.trim().toLowerCase();
    const name = personName?.trim().toLowerCase();
    if (founder && name && founder === name) {
      return { label: copy.home.roleHeadCoach, accent: true };
    }
    return { label: copy.home.roleCoach, accent: true };
  }
  return { label: copy.home.roleAthlete, accent: false };
}

function PersonCard({
  person,
  locale,
  founderName,
  clubName,
}: {
  person: HomePerson;
  locale: PublicLocale;
  founderName?: string | null;
  clubName?: string | null;
}) {
  const copy = t(locale);
  const photo = mediaUrl(person.photoKey);
  const modalities = displayPersonModalities(person);
  const snippet = homePersonSnippet(person);
  const badge = roleBadge(person.role, copy, founderName, person.name);
  const modalityLine = modalities.map((m) => m.name).join(", ");

  return (
    <article
      className="flex flex-col overflow-hidden rounded-xl border border-line bg-panel"
      data-testid="home-person-card"
    >
      <div className="relative">
        <PersonPhoto
          src={photo}
          alt={person.name}
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
          clubName={clubName}
          className="md:h-auto"
        />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/90 via-ink/40 to-transparent px-4 pb-3 pt-10">
          <span
            className={
              badge.accent
                ? "inline-flex rounded-sm bg-accent px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-white"
                : "inline-flex rounded-sm bg-panel-2/95 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-cream"
            }
          >
            {badge.label}
          </span>
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="font-display text-2xl tracking-wide text-cream uppercase">{person.name}</h3>
        {modalityLine ? (
          <p className="text-sm text-muted" data-testid="home-person-modalities">
            {modalityLine}
          </p>
        ) : null}
        {snippet ? (
          <p className="text-sm leading-relaxed text-cream/80" data-testid="home-person-snippet">
            {snippet}
          </p>
        ) : null}
      </div>
    </article>
  );
}

export function HomePeopleSection({
  locale,
  coaches,
  fighters,
  publicNavPaths,
  clubName,
  founderName,
}: Props & { founderName?: string | null }) {
  const copy = t(locale);
  const people = [...coaches, ...fighters];
  if (people.length === 0) return null;

  const showCoachesLink = pathInNav(publicNavPaths, "/coaches");
  const showFightersLink = pathInNav(publicNavPaths, "/lutadores");
  const teamHref = showCoachesLink ? "/coaches" : showFightersLink ? "/lutadores" : null;

  return (
    <section className="border-b border-line bg-ink">
      <div className="mx-auto max-w-[1200px] px-6 py-16 md:py-24">
        <div className="mb-10 max-w-2xl">
          <h2 className="font-display text-5xl tracking-wide text-cream md:text-6xl">
            {copy.home.teamTitle}
          </h2>
          <p className="mt-3 text-muted">{copy.home.teamIntro}</p>
        </div>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {people.map((p) => (
            <PersonCard
              key={p.id}
              person={p}
              locale={locale}
              founderName={founderName}
              clubName={clubName}
            />
          ))}
          {teamHref ? (
            <Link
              href={teamHref}
              className="flex min-h-[280px] flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-line-strong bg-transparent p-6 text-center transition hover:border-accent hover:bg-panel/40"
              data-testid="home-people-see-all"
            >
              <span className="font-display text-2xl tracking-wide text-cream uppercase">
                {copy.home.seeFullTeam}
              </span>
              <ArrowRight className="h-6 w-6 text-accent-bright" aria-hidden />
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  );
}
