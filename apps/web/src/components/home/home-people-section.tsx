import Link from "next/link";
import type { PublicLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils";
import type { HomePerson } from "./types";

type Props = {
  locale: PublicLocale;
  coaches: HomePerson[];
  fighters: HomePerson[];
  /** CMS title for the fighters block (page "home.team" intro). */
  fightersTitle?: string | null;
};

function PersonCard({ person }: { person: HomePerson }) {
  const photo = mediaUrl(person.photoKey);
  return (
    <article className="overflow-hidden border border-line bg-panel">
      <div
        className="aspect-[4/5] bg-panel-2 bg-cover bg-center"
        style={photo ? { backgroundImage: `url(${photo})` } : undefined}
        role={photo ? "img" : undefined}
        aria-label={photo ? person.name : undefined}
      />
      <div className="p-4">
        <h3 className="font-display text-2xl text-cream">{person.name}</h3>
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
}: {
  title: string;
  href: string;
  seeAll: string;
  people: HomePerson[];
}) {
  return (
    <div>
      <div className="mb-8 flex items-end justify-between gap-4">
        <h2 className="font-display text-5xl tracking-wide text-cream">{title}</h2>
        <Link href={href} className="inline-flex min-h-11 items-center text-sm uppercase tracking-widest text-accent-bright">
          {seeAll}
        </Link>
      </div>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {people.slice(0, 4).map((p) => (
          <PersonCard key={p.id} person={p} />
        ))}
      </div>
    </div>
  );
}

export function HomePeopleSection({ locale, coaches, fighters, fightersTitle }: Props) {
  const copy = t(locale);
  return (
    <section className="border-t border-line bg-ink">
      <div className="mx-auto max-w-6xl space-y-16 px-5 py-16 md:py-24">
        {coaches.length > 0 && (
          <PeopleBlock
            title={copy.home.coaches}
            href="/coaches"
            seeAll={copy.footer.seeAll}
            people={coaches}
          />
        )}
        {fighters.length > 0 && (
          <PeopleBlock
            title={fightersTitle?.trim() || copy.home.fighters}
            href="/lutadores"
            seeAll={copy.footer.seeAll}
            people={fighters}
          />
        )}
      </div>
    </section>
  );
}
