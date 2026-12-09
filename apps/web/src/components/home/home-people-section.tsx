import Link from "next/link";
import type { PublicLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils";
import { displayPersonModalities, peopleLayoutMode, peopleRosterClass } from "@/lib/people-public";
import { PersonBio } from "@/components/person-bio";
import { PersonModalityTags } from "@/components/person-modality-tags";
import { PersonPhoto } from "@/components/person-photo";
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
  readMore,
  readLess,
}: {
  person: HomePerson;
  featured?: boolean;
  modalitiesLabel: string;
  readMore: string;
  readLess: string;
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
        <PersonPhoto
          src={photo}
          alt={person.name}
          sizes="(max-width: 768px) 100vw, 18rem"
          priority
        />
        <div className="flex flex-col justify-center p-6 md:p-8">
          <h3 className="font-display text-3xl text-cream md:text-4xl">{person.name}</h3>
          {tags}
          <PersonBio
            text={person.bio}
            full
            readMore={readMore}
            readLess={readLess}
            className="mt-4 max-w-prose text-muted"
          />
        </div>
      </article>
    );
  }

  return (
    <article className="overflow-hidden border border-line bg-panel" data-testid="home-person-card">
      <PersonPhoto src={photo} alt={person.name} sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" />
      <div className="p-4">
        <h3 className="font-display text-2xl text-cream">{person.name}</h3>
        {tags}
        <PersonBio
          text={person.bio}
          readMore={readMore}
          readLess={readLess}
          className="mt-2 text-muted"
        />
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
  readMore,
  readLess,
}: {
  title: string;
  href: string;
  seeAll: string;
  people: HomePerson[];
  modalitiesLabel: string;
  readMore: string;
  readLess: string;
}) {
  if (people.length === 0) return null;

  const mode = peopleLayoutMode(people.length);
  // Home roster skips the page `mt-12` offset from peopleRosterClass.
  const rosterClass = peopleRosterClass(people.length).replace(/^mt-12\s?/, "");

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
      <div className={rosterClass} data-layout={mode}>
        {people.map((p) => (
          <PersonCard
            key={p.id}
            person={p}
            featured={mode === "featured"}
            modalitiesLabel={modalitiesLabel}
            readMore={readMore}
            readLess={readLess}
          />
        ))}
      </div>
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
          readMore={copy.coaches.readMore}
          readLess={copy.coaches.readLess}
        />
        <PeopleBlock
          title={fightersTitle?.trim() || copy.home.fighters}
          href="/lutadores"
          seeAll={copy.footer.seeAll}
          people={fighters}
          modalitiesLabel={copy.fighters.modalitiesLabel}
          readMore={copy.fighters.readMore}
          readLess={copy.fighters.readLess}
        />
      </div>
    </section>
  );
}
