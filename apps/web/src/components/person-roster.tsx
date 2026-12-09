import { mediaUrl } from "@/lib/utils";
import {
  displayPersonModalities,
  peopleLayoutMode,
  peopleRosterClass,
  type PublicPerson,
} from "@/lib/people-public";
import { PersonBio } from "@/components/person-bio";
import { PersonModalityTags } from "@/components/person-modality-tags";
import { PersonPhoto } from "@/components/person-photo";

export type PersonRosterCopy = {
  modalitiesLabel: string;
  moreLabel: (n: number) => string;
  readMore: string;
  readLess: string;
};

type Props = {
  people: PublicPerson[];
  copy: PersonRosterCopy;
  /** When true, show weight under the name (fighters). */
  showWeight?: boolean;
};

/**
 * Adaptive roster: 1 = featured centred card; 2 = centred pair; 3+ = responsive grid.
 * Photo is always 4:5 via PersonPhoto.
 */
export function PersonRoster({ people, copy, showWeight = false }: Props) {
  if (!people.length) return null;
  const mode = peopleLayoutMode(people.length);

  return (
    <div className={peopleRosterClass(people.length)} data-testid="person-roster" data-layout={mode}>
      {people.map((p) =>
        mode === "featured" ? (
          <FeaturedPersonCard key={p.id} person={p} copy={copy} showWeight={showWeight} />
        ) : (
          <GridPersonCard key={p.id} person={p} copy={copy} showWeight={showWeight} />
        ),
      )}
    </div>
  );
}

function FeaturedPersonCard({
  person,
  copy,
  showWeight,
}: {
  person: PublicPerson;
  copy: PersonRosterCopy;
  showWeight: boolean;
}) {
  const photo = mediaUrl(person.photoKey);
  const modalities = displayPersonModalities(person);
  return (
    <article
      className="grid h-full overflow-hidden border border-line bg-panel md:grid-cols-[minmax(0,20rem)_1fr]"
      data-testid="person-card-featured"
    >
      <PersonPhoto src={photo} alt={person.name} sizes="(max-width: 768px) 100vw, 20rem" priority />
      <div className="flex flex-col justify-center p-6 md:p-8">
        <h2 className="font-display text-3xl text-cream md:text-4xl">{person.name}</h2>
        <PersonModalityTags
          modalities={modalities}
          label={copy.modalitiesLabel}
          moreLabel={copy.moreLabel}
          featured
          className="mt-2"
        />
        {showWeight && person.weightKg != null ? (
          <p className="mt-2 text-sm uppercase tracking-widest text-accent-bright">{person.weightKg} kg</p>
        ) : null}
        {person.bio ? (
          <PersonBio
            text={person.bio}
            full
            readMore={copy.readMore}
            readLess={copy.readLess}
            className="mt-4 max-w-prose"
          />
        ) : null}
        {!!person.titles?.length ? (
          <ul className="mt-4 flex flex-wrap gap-2">
            {person.titles.map((title) => (
              <li key={title} className="border border-line-strong px-2 py-1 text-xs text-cream/80">
                {title}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </article>
  );
}

function GridPersonCard({
  person,
  copy,
  showWeight,
}: {
  person: PublicPerson;
  copy: PersonRosterCopy;
  showWeight: boolean;
}) {
  const photo = mediaUrl(person.photoKey);
  const modalities = displayPersonModalities(person);
  return (
    <article
      className="flex h-full flex-col overflow-hidden border border-line bg-panel"
      data-testid="person-card"
    >
      <PersonPhoto
        src={photo}
        alt={person.name}
        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
      />
      <div className="flex flex-1 flex-col p-5">
        <h2 className="font-display text-3xl text-cream">{person.name}</h2>
        <PersonModalityTags
          modalities={modalities}
          label={copy.modalitiesLabel}
          moreLabel={copy.moreLabel}
          className="mt-1"
        />
        {showWeight && person.weightKg != null ? (
          <p className="mt-1 text-sm uppercase tracking-widest text-accent-bright">{person.weightKg} kg</p>
        ) : null}
        {person.bio ? (
          <PersonBio text={person.bio} readMore={copy.readMore} readLess={copy.readLess} />
        ) : null}
        {!!person.titles?.length ? (
          <ul className="mt-4 flex flex-wrap gap-2">
            {person.titles.map((title) => (
              <li key={title} className="border border-line-strong px-2 py-1 text-xs text-cream/80">
                {title}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </article>
  );
}
