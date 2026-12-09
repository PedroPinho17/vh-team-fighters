import Link from "next/link";
import type { PublicLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils";
import { displayPersonModalities } from "@/lib/people-public";
import { PersonModalityTags } from "@/components/person-modality-tags";
import type { HomePerson } from "./types";

type Props = {
  locale: PublicLocale;
  coaches: HomePerson[];
  fighters: HomePerson[];
  /** CMS title for the fighters block (page "home.team" intro). */
  fightersTitle?: string | null;
};

function PersonCard({
  person,
  featured = false,
  modalitiesLabel,
}: {
  person: HomePerson;
  featured?: boolean;
  modalitiesLabel: string;
}) {
  const photo = mediaUrl(person.photoKey);
  const modalities = displayPersonModalities(person);
  const tags = (
    <PersonModalityTags
      modalities={modalities}
      label={modalitiesLabel}
      moreLabel={(n) => `+${n}`}
      featured={featured}
      className={featured ? "mt-2" : "mt-1"}
    />
  );

  if (featured) {
    return (
      <article
        className="grid overflow-hidden border border-line bg-panel md:grid-cols-[minmax(0,18rem)_1fr]"
        data-testid="home-person-featured"
      >
        <div
          className="aspect-[4/5] bg-panel-2 bg-cover bg-center md:aspect-auto md:min-h-[22rem]"
          style={photo ? { backgroundImage: `url(${photo})` } : undefined}
          role={photo ? "img" : undefined}
          aria-label={photo ? person.name : undefined}
        />
        <div className="flex flex-col justify-center p-6 md:p-8">
          <h3 className="font-display text-3xl text-cream md:text-4xl">{person.name}</h3>
          {tags}
          <p className="mt-4 max-w-prose text-sm leading-relaxed text-muted md:text-base">
            {person.bio}
          </p>
        </div>
      </article>
    );
  }

  return (
    <article className="overflow-hidden border border-line bg-panel" data-testid="home-person-card">
      <div
        className="aspect-[4/5] bg-panel-2 bg-cover bg-center"
        style={photo ? { backgroundImage: `url(${photo})` } : undefined}
        role={photo ? "img" : undefined}
        aria-label={photo ? person.name : undefined}
      />
      <div className="p-4">
        <h3 className="font-display text-2xl text-cream">{person.name}</h3>
        {tags}
        <p className="mt-2 line-clamp-2 text-sm text-muted">{person.bio}</p>
      </div>
    </article>
  );
}

function PeopleBlock({
  title,
  href,
  seeAll,
  people,
  modalitiesLabel,
}: {
  title: string;
  href: string;
  seeAll: string;
  people: HomePerson[];
  modalitiesLabel: string;
}) {
  if (people.length === 0) return null;

  const single = people.length === 1;

  return (
    <div data-testid="home-people-block">
      <div className="mb-8 flex items-end justify-between gap-4">
        <h2 className="font-display text-5xl tracking-wide text-cream">{title}</h2>
        <Link
          href={href}
          className="inline-flex min-h-11 items-center text-sm uppercase tracking-widest text-accent-bright"
        >
          {seeAll}
        </Link>
      </div>
      {single ? (
        <PersonCard person={people[0]} featured modalitiesLabel={modalitiesLabel} />
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {people.map((p) => (
            <PersonCard key={p.id} person={p} modalitiesLabel={modalitiesLabel} />
          ))}
        </div>
      )}
    </div>
  );
}

export function HomePeopleSection({ locale, coaches, fighters, fightersTitle }: Props) {
  const copy = t(locale);
  if (coaches.length === 0 && fighters.length === 0) return null;

  return (
    <section className="border-t border-line bg-ink">
      <div className="mx-auto max-w-6xl space-y-16 px-5 py-16 md:py-24">
        <PeopleBlock
          title={copy.home.coaches}
          href="/coaches"
          seeAll={copy.footer.seeAll}
          people={coaches}
          modalitiesLabel={copy.coaches.modalitiesLabel}
        />
        <PeopleBlock
          title={fightersTitle?.trim() || copy.home.fighters}
          href="/lutadores"
          seeAll={copy.footer.seeAll}
          people={fighters}
          modalitiesLabel={copy.fighters.modalitiesLabel}
        />
      </div>
    </section>
  );
}
