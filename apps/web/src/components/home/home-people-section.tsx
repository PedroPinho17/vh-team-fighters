import Link from "next/link";
import type { PublicLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils";
import {
  displayPersonModalities,
  homePersonSnippet,
  peopleLayoutMode,
} from "@/lib/people-public";
import { PersonModalityTags } from "@/components/person-modality-tags";
import { PersonPhoto } from "@/components/person-photo";
import type { HomePerson } from "./types";

type Props = {
  locale: PublicLocale;
  coaches: HomePerson[];
  fighters: HomePerson[];
  /** CMS title for the fighters block (page "home.team"). */
  fightersTitle?: string | null;
  /** CMS intro / subtitle for the fighters block. */
  fightersSubtitle?: string | null;
  /** Paths present in the public menu — hide "see all" when the target is hidden. */
  publicNavPaths?: ReadonlySet<string>;
};

function homeRosterClass(count: number): string {
  const mode = peopleLayoutMode(count);
  if (mode === "featured") return "mx-auto w-full max-w-[880px]";
  if (mode === "pair") {
    return "mx-auto flex w-full max-w-3xl flex-wrap justify-center gap-6";
  }
  return "grid gap-6 sm:grid-cols-2 lg:grid-cols-3";
}

function PersonCard({
  person,
  featured = false,
  modalitiesLabel,
  compactWidth = false,
}: {
  person: HomePerson;
  featured?: boolean;
  modalitiesLabel: string;
  compactWidth?: boolean;
}) {
  const photo = mediaUrl(person.photoKey);
  const modalities = displayPersonModalities(person);
  const snippet = homePersonSnippet(person);
  const tags = (
    <PersonModalityTags
      modalities={modalities}
      label={modalitiesLabel}
      moreLabel={(n) => `+${n}`}
      featured={featured}
      showOverflow={false}
      className={featured ? "mt-2" : "mt-1"}
    />
  );

  if (featured) {
    return (
      <article
        className="grid overflow-hidden border border-line bg-panel md:grid-cols-[minmax(0,18rem)_1fr]"
        data-testid="home-person-featured"
      >
        <PersonPhoto
          src={photo}
          alt={person.name}
          sizes="(max-width: 768px) 100vw, 18rem"
          priority
        />
        <div className="flex flex-col justify-center p-6 md:p-8">
          <h3 className="font-display text-3xl text-cream md:text-4xl">{person.name}</h3>
          {tags}
          {snippet ? (
            <p className="mt-4 line-clamp-3 max-w-prose text-sm leading-relaxed text-muted md:text-base">
              {snippet}
            </p>
          ) : null}
        </div>
      </article>
    );
  }

  return (
    <article
      className={
        compactWidth
          ? "w-full max-w-[360px] overflow-hidden border border-line bg-panel"
          : "overflow-hidden border border-line bg-panel"
      }
      data-testid="home-person-card"
    >
      <PersonPhoto src={photo} alt={person.name} sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" />
      <div className="p-4">
        <h3 className="font-display text-2xl text-cream">{person.name}</h3>
        {tags}
        {snippet ? (
          <p className="mt-2 line-clamp-3 text-sm text-muted">{snippet}</p>
        ) : null}
      </div>
    </article>
  );
}

function PeopleBlock({
  title,
  subtitle,
  href,
  seeAll,
  showSeeAll,
  people,
  modalitiesLabel,
}: {
  title: string;
  subtitle?: string | null;
  href: string;
  seeAll: string;
  showSeeAll: boolean;
  people: HomePerson[];
  modalitiesLabel: string;
}) {
  if (people.length === 0) return null;

  const mode = peopleLayoutMode(people.length);
  const rosterClass = homeRosterClass(people.length);
  const compactWidth = mode === "pair";

  return (
    <div data-testid="home-people-block">
      <div className="mb-8 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-display text-5xl tracking-wide text-cream">{title}</h2>
          {subtitle?.trim() ? (
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted md:text-base">
              {subtitle.trim()}
            </p>
          ) : null}
        </div>
        {showSeeAll ? (
          <Link
            href={href}
            className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap text-sm uppercase tracking-widest text-accent-bright"
          >
            {seeAll}
          </Link>
        ) : null}
      </div>
      <div className={rosterClass} data-layout={mode}>
        {people.map((p) => (
          <PersonCard
            key={p.id}
            person={p}
            featured={mode === "featured"}
            modalitiesLabel={modalitiesLabel}
            compactWidth={compactWidth}
          />
        ))}
      </div>
    </div>
  );
}

function pathInNav(paths: ReadonlySet<string> | undefined, href: string): boolean {
  return paths ? paths.has(href) : true;
}

export function HomePeopleSection({
  locale,
  coaches,
  fighters,
  fightersTitle,
  fightersSubtitle,
  publicNavPaths,
}: Props) {
  const copy = t(locale);
  if (coaches.length === 0 && fighters.length === 0) return null;

  return (
    <section className="border-t border-line bg-ink">
      <div className="mx-auto max-w-6xl space-y-16 px-5 py-16 md:py-24">
        <PeopleBlock
          title={copy.home.coaches}
          subtitle={copy.home.coachesIntro}
          href="/coaches"
          seeAll={copy.footer.seeAll}
          showSeeAll={pathInNav(publicNavPaths, "/coaches")}
          people={coaches}
          modalitiesLabel={copy.coaches.modalitiesLabel}
        />
        <PeopleBlock
          title={fightersTitle?.trim() || copy.home.fighters}
          subtitle={fightersSubtitle?.trim() || copy.home.fightersIntro}
          href="/lutadores"
          seeAll={copy.footer.seeAll}
          showSeeAll={pathInNav(publicNavPaths, "/lutadores")}
          people={fighters}
          modalitiesLabel={copy.fighters.modalitiesLabel}
        />
      </div>
    </section>
  );
}