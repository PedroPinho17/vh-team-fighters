import { Star, Trophy } from "lucide-react";
import type { PublicLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { cn, mediaUrl } from "@/lib/utils";
import { homeCardHighlight, homeCardModalities } from "@/lib/people-public";
import { PersonPhoto } from "@/components/person-photo";
import { SeeMoreLink } from "@/components/see-more-link";
import { HomePeopleCarousel } from "./home-people-carousel";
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
  founderId?: string | null;
  /** SiteSettings.historyFoundedYear, for the founder's highlight line. */
  foundedYear?: number | null;
};

const TAG = "inline-flex rounded-sm px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest";
const NUMBER_LOCALE: Record<PublicLocale, string> = { pt: "pt-PT", en: "en-GB", es: "es-ES", fr: "fr-FR" };

function pathInNav(paths: ReadonlySet<string> | undefined, href: string): boolean {
  return paths ? paths.has(href) : true;
}

function roleBadge(
  role: string,
  copy: ReturnType<typeof t>,
  founderId?: string | null,
  personId?: string,
): { label: string; accent: boolean } {
  const isCoach = role === "COACH";
  if (isCoach) {
    if (founderId && personId && founderId === personId) {
      return { label: copy.home.roleHeadCoach, accent: true };
    }
    return { label: copy.home.roleCoach, accent: true };
  }
  return { label: copy.home.roleAthlete, accent: false };
}

function PersonCard({
  person,
  locale,
  founderId,
  foundedYear,
  clubName,
}: {
  person: HomePerson;
  locale: PublicLocale;
  founderId?: string | null;
  foundedYear?: number | null;
  clubName?: string | null;
}) {
  const copy = t(locale);
  const photo = mediaUrl(person.photoKey);
  const isCoach = person.role === "COACH";
  const badge = roleBadge(person.role, copy, founderId, person.id);
  const modalities = homeCardModalities(person);
  const highlight = homeCardHighlight(person, {
    isFounder: Boolean(founderId && founderId === person.id),
    foundedYear,
    founderTemplate: copy.home.teamFounderSince,
  });
  const weight =
    !isCoach && typeof person.weightKg === "number" && Number.isFinite(person.weightKg) && person.weightKg > 0
      ? new Intl.NumberFormat(NUMBER_LOCALE[locale], { maximumFractionDigits: 1 }).format(person.weightKg)
      : null;
  const Icon = highlight?.kind === "title" ? Trophy : highlight?.kind === "founder" ? Star : null;

  return (
    <article
      className={cn(
        "flex h-full w-full flex-col overflow-hidden rounded-xl border bg-panel",
        isCoach ? "border-[#4A2328]" : "border-line",
      )}
      data-testid="home-person-card"
    >
      <div className="relative">
        <PersonPhoto
          src={photo}
          alt={person.name}
          sizes="(max-width: 480px) 85vw, (max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw"
          clubName={clubName}
          className="md:h-auto"
          imageClassName="object-[center_25%]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[45%] bg-gradient-to-t from-ink/90 to-transparent"
        />
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <span className={cn(TAG, badge.accent ? "bg-accent text-white" : "bg-ink/70 text-cream backdrop-blur-sm")}>
            {badge.label}
          </span>
          {weight ? (
            <span className={cn(TAG, "bg-ink/70 text-cream backdrop-blur-sm")} data-testid="home-person-weight">
              {weight} kg
            </span>
          ) : null}
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-5">
        <h3 className="font-display text-[28px] uppercase leading-none tracking-wide text-cream">{person.name}</h3>
        {modalities.length > 0 ? (
          <p
            className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-bright"
            data-testid="home-person-modalities"
          >
            {modalities.join(" · ")}
          </p>
        ) : null}
        {highlight ? (
          <p
            className="mt-auto flex items-start gap-2 border-t border-line pt-3 text-sm leading-snug text-cream/80"
            data-testid="home-person-snippet"
            data-kind={highlight.kind}
          >
            {Icon ? <Icon className="mt-0.5 h-4 w-4 shrink-0 text-accent-bright" aria-hidden /> : null}
            <span>{highlight.text}</span>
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
  founderId,
  foundedYear,
}: Props) {
  const copy = t(locale);
  // Featured on home (pickHomeFeatured upstream), coaches first.
  const people = [...coaches, ...fighters];
  if (people.length === 0) return null;

  const showCoachesLink = pathInNav(publicNavPaths, "/coaches");
  const showFightersLink = pathInNav(publicNavPaths, "/lutadores");
  // The section mixes coaches and athletes: one button per team page in the menu.
  const teamLinks = [
    showCoachesLink ? { key: "coaches", href: "/coaches", label: copy.home.seeCoaches } : null,
    showFightersLink ? { key: "fighters", href: "/lutadores", label: copy.home.seeFighters } : null,
  ].filter((l): l is { key: string; href: string; label: string } => l !== null);

  return (
    <section className="border-b border-line bg-ink">
      <div className="mx-auto max-w-[1200px] px-6 py-16 md:py-24">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <h2 className="font-display text-5xl tracking-wide text-cream md:text-6xl">
              {copy.home.teamTitle}
            </h2>
            <p className="mt-3 text-muted">{copy.home.teamIntro}</p>
          </div>
          {teamLinks.length ? (
            <div className="hidden flex-wrap gap-3 md:flex" data-testid="home-people-see-all">
              {teamLinks.map((l) => (
                <SeeMoreLink key={l.key} href={l.href} testId={`home-people-see-${l.key}`}>
                  {l.label}
                </SeeMoreLink>
              ))}
            </div>
          ) : null}
        </div>
        <HomePeopleCarousel
          label={copy.home.teamCarouselLabel}
          prevLabel={copy.home.teamCarouselPrev}
          nextLabel={copy.home.teamCarouselNext}
          pageLabel={copy.home.teamCarouselPage}
        >
          {people.map((p) => (
            <PersonCard
              key={p.id}
              person={p}
              locale={locale}
              founderId={founderId}
              foundedYear={foundedYear}
              clubName={clubName}
            />
          ))}
        </HomePeopleCarousel>
        {teamLinks.length ? (
          <div className="mt-8 flex flex-col gap-3 md:hidden" data-testid="home-people-see-all-mobile">
            {teamLinks.map((l) => (
              <SeeMoreLink key={l.key} href={l.href} className="w-full" testId={`home-people-see-${l.key}-mobile`}>
                {l.label}
              </SeeMoreLink>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
