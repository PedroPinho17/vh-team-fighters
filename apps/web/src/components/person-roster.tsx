import { mediaUrl } from "@/lib/utils";
import {
  displayPersonModalities,
  peopleLayoutMode,
  peopleRosterClass,
  personAnchorId,
  type PublicPerson,
} from "@/lib/people-public";
import { CoachCareer, type CoachCareerCopy } from "@/components/coach-career";
import { PersonBio } from "@/components/person-bio";
import { PersonModalityTags } from "@/components/person-modality-tags";
import { PersonPhoto } from "@/components/person-photo";

export type PersonRosterCopy = {
  modalitiesLabel: string;
  /** Plain template with `{n}` (e.g. `+{n}`) — never a function (RSC boundary). */
  moreLabelTemplate?: string;
  readMore: string;
  readLess: string;
  /** Optional role badge (e.g. Coach). */
  roleBadge?: string;
  roleHeadCoachBadge?: string;
  modalitiesHeading?: string;
  titlesHeading?: string;
};

type Props = {
  people: PublicPerson[];
  copy: PersonRosterCopy;
  /** When true, show weight under the name (fighters). */
  showWeight?: boolean;
  /**
   * `adaptive` — featured / pair / grid (lutadores).
   * `profile` — large horizontal cards for every coach (Phase 1 redesign).
   */
  variant?: "adaptive" | "profile";
  clubName?: string | null;
  /** Club founder Person id — Head coach badge compares by id, not name. */
  founderId?: string | null;
  /** Percurso section under each profile card (coaches page). */
  careerCopy?: CoachCareerCopy;
};

/**
 * Adaptive roster: 1 = featured centred card; 2 = centred pair; 3+ = responsive grid.
 * Profile variant: every person gets a large photo+bio card.
 */
export function PersonRoster({
  people,
  copy,
  showWeight = false,
  variant = "adaptive",
  clubName,
  founderId,
  careerCopy,
}: Props) {
  if (!people.length) return null;

  if (variant === "profile") {
    return (
      <div className="mt-12 space-y-8" data-testid="person-roster" data-layout="profile">
        {people.map((p) => (
          <ProfilePersonCard
            key={p.id}
            person={p}
            copy={copy}
            clubName={clubName}
            founderId={founderId}
            careerCopy={careerCopy}
          />
        ))}
      </div>
    );
  }

  const mode = peopleLayoutMode(people.length);

  return (
    <div className={peopleRosterClass(people.length)} data-testid="person-roster" data-layout={mode}>
      {people.map((p) =>
        mode === "featured" ? (
          <FeaturedPersonCard
            key={p.id}
            person={p}
            copy={copy}
            showWeight={showWeight}
            clubName={clubName}
          />
        ) : (
          <GridPersonCard
            key={p.id}
            person={p}
            copy={copy}
            showWeight={showWeight}
            clubName={clubName}
          />
        ),
      )}
    </div>
  );
}

function ProfilePersonCard({
  person,
  copy,
  clubName,
  founderId,
  careerCopy,
}: {
  person: PublicPerson;
  copy: PersonRosterCopy;
  clubName?: string | null;
  founderId?: string | null;
  careerCopy?: CoachCareerCopy;
}) {
  const photo = mediaUrl(person.photoKey);
  const modalities = displayPersonModalities(person);
  const isFounder = Boolean(founderId) && person.id === founderId;
  const badge = isFounder
    ? copy.roleHeadCoachBadge || copy.roleBadge || "Coach"
    : copy.roleBadge || "Coach";

  return (
    <div>
      <article
        id={personAnchorId(person.id)}
        className="grid scroll-mt-28 overflow-hidden rounded-2xl border border-line bg-panel md:grid-cols-[minmax(280px,0.9fr)_1.1fr] md:min-h-[520px]"
        data-testid="person-card-profile"
      >
        <PersonPhoto
          src={photo}
          alt={person.name}
          sizes="(max-width: 768px) 100vw, 40vw"
          priority
          clubName={clubName}
          className="md:min-h-[520px] md:aspect-auto"
        />
        <div className="flex flex-col justify-center p-6 md:p-10">
          <span className="inline-flex w-fit rounded-sm bg-accent px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-white">
            {badge}
          </span>
          <h2 className="mt-4 font-display text-5xl tracking-wide text-cream md:text-6xl lg:text-[4.5rem]">
            {person.name}
          </h2>
          {person.bio ? (
            <PersonBio
              text={person.bio}
              full
              readMore={copy.readMore}
              readLess={copy.readLess}
              className="mt-4 max-w-prose text-cream/85"
            />
          ) : null}
          {modalities.length > 0 ? (
            <div className="mt-6">
              {copy.modalitiesHeading ? (
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                  {copy.modalitiesHeading}
                </p>
              ) : null}
              <ul className="mt-2 flex flex-wrap gap-2" aria-label={copy.modalitiesLabel}>
                {modalities.map((m) => (
                  <li
                    key={m.id}
                    className="rounded-full border border-line-strong px-3 py-1.5 text-xs uppercase tracking-wider text-cream/85"
                  >
                    {m.name}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {!!person.titles?.length ? (
            <div className="mt-6">
              {copy.titlesHeading ? (
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                  {copy.titlesHeading}
                </p>
              ) : null}
              <ul className="mt-2 space-y-1.5">
                {person.titles.map((title) => (
                  <li key={title} className="text-sm text-cream/85">
                    {title}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </article>
      {careerCopy ? <CoachCareer person={person} copy={careerCopy} clubName={clubName} /> : null}
    </div>
  );
}

function FeaturedPersonCard({
  person,
  copy,
  showWeight,
  clubName,
}: {
  person: PublicPerson;
  copy: PersonRosterCopy;
  showWeight: boolean;
  clubName?: string | null;
}) {
  const photo = mediaUrl(person.photoKey);
  const modalities = displayPersonModalities(person);
  return (
    <article
      className="grid h-full overflow-hidden rounded-xl border border-line bg-panel md:grid-cols-[minmax(0,20rem)_1fr]"
      data-testid="person-card-featured"
    >
      <PersonPhoto
        src={photo}
        alt={person.name}
        sizes="(max-width: 768px) 100vw, 20rem"
        priority
        clubName={clubName}
      />
      <div className="flex flex-col justify-center p-6 md:p-8">
        <h2 className="font-display text-3xl text-cream md:text-4xl">{person.name}</h2>
        <PersonModalityTags
          modalities={modalities}
          label={copy.modalitiesLabel}
          moreLabelTemplate={copy.moreLabelTemplate}
          featured
          className="mt-2"
        />
        {showWeight && person.weightKg != null ? (
          <p className="mt-2 text-sm uppercase tracking-widest text-accent-bright">
            {person.weightKg} kg
          </p>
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
  clubName,
}: {
  person: PublicPerson;
  copy: PersonRosterCopy;
  showWeight: boolean;
  clubName?: string | null;
}) {
  const photo = mediaUrl(person.photoKey);
  const modalities = displayPersonModalities(person);
  return (
    <article
      className="flex h-full flex-col overflow-hidden rounded-xl border border-line bg-panel"
      data-testid="person-card"
    >
      <PersonPhoto
        src={photo}
        alt={person.name}
        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
        clubName={clubName}
      />
      <div className="flex flex-1 flex-col p-5">
        <h2 className="font-display text-3xl text-cream">{person.name}</h2>
        <PersonModalityTags
          modalities={modalities}
          label={copy.modalitiesLabel}
          moreLabelTemplate={copy.moreLabelTemplate}
          className="mt-1"
        />
        {showWeight && person.weightKg != null ? (
          <p className="mt-1 text-sm uppercase tracking-widest text-accent-bright">
            {person.weightKg} kg
          </p>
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
