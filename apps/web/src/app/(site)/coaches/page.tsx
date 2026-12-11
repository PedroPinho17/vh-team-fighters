import Link from "next/link";
import { publicGet } from "@/lib/api";
import type { Metadata } from "next";
import { getRequestLocale } from "@/lib/locale-server";
import { t } from "@/lib/i18n";
import { getSiteContent, whatsappDigits } from "@/lib/site-content";
import {
  modalitiesWithPeople,
  peopleEmptyFiltered,
  withLocalizedModalities,
  type PublicPerson,
} from "@/lib/people-public";
import { PersonModalityFilter } from "@/components/person-modality-filter";
import { PersonRoster } from "@/components/person-roster";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const copy = t(await getRequestLocale()).coaches;
  return { title: copy.title, description: copy.metaDescription };
}

type PageProps = {
  searchParams?: Promise<{ modality?: string; lang?: string }>;
};

export default async function CoachesPage({ searchParams }: PageProps) {
  const locale = await getRequestLocale();
  const copy = t(locale);
  const coachesCopy = copy.coaches;
  const params = (await searchParams) ?? {};
  const modalitySlug = params.modality?.trim() || null;
  const lang = params.lang?.trim() || null;

  const [allPeople, content] = await Promise.all([
    publicGet<PublicPerson[]>("/api/public/people?role=COACH").catch(() => [] as PublicPerson[]),
    getSiteContent(),
  ]);
  const catalog = content.modalities.filter((m) => m.published !== false && m.slug);
  const localizedPeople = withLocalizedModalities(allPeople, catalog);
  const filterOptions = modalitiesWithPeople(localizedPeople, catalog);
  const people = modalitySlug
    ? localizedPeople.filter((p) => p.modalities?.some((m) => m.slug === modalitySlug))
    : localizedPeople;
  const activeModalityName = modalitySlug
    ? (filterOptions.find((m) => m.slug === modalitySlug)?.name ??
      catalog.find((m) => m.slug === modalitySlug)?.name ??
      modalitySlug)
    : null;
  const ctaName = people[0]?.name || localizedPeople[0]?.name || "";
  const waDigits = whatsappDigits(content.settings?.associationWhatsapp);

  return (
    <div className="bg-ink">
      <div className="mx-auto max-w-[1200px] px-6 pb-20 pt-10 md:pt-14">
        <p className="text-sm text-muted">
          {copy.history.breadcrumbClub} / <span className="text-cream">{coachesCopy.title}</span>
        </p>
        <h1 className="mt-3 font-display text-6xl tracking-wide text-cream md:text-7xl lg:text-[5.5rem]">
          {coachesCopy.title}
        </h1>
        <p className="mt-3 max-w-2xl text-lg text-cream/70">{coachesCopy.intro}</p>
        <PersonModalityFilter
          path="/coaches"
          options={filterOptions.map((m) => ({ slug: m.slug, name: m.name }))}
          activeSlug={modalitySlug}
          lang={lang}
          allLabel={coachesCopy.filterAll}
          filterLabel={coachesCopy.filterLabel}
          peopleCount={localizedPeople.length}
        />
        {people.length ? (
          <PersonRoster
            people={people}
            variant="profile"
            clubName={content.settings?.clubName}
            founderName={content.settings?.historyFounderName}
            copy={{
              modalitiesLabel: coachesCopy.modalitiesLabel,
              modalitiesHeading: coachesCopy.modalitiesHeading,
              titlesHeading: coachesCopy.titlesHeading,
              roleBadge: coachesCopy.roleBadge,
              roleHeadCoachBadge: coachesCopy.roleHeadCoach,
              moreLabelTemplate: "+{n}",
              readMore: coachesCopy.readMore,
              readLess: coachesCopy.readLess,
            }}
            careerCopy={{
              careerTitle: coachesCopy.careerTitle,
              careerSubtitle: coachesCopy.careerSubtitle,
              downloadCv: coachesCopy.downloadCv,
              yearsInMartialArts: coachesCopy.yearsInMartialArts,
              foundedClub: coachesCopy.foundedClub,
              championsSince: coachesCopy.championsSince,
              championsSinceLabel: coachesCopy.championsSinceLabel,
              timelineHeading: coachesCopy.timelineHeading,
              credentialsHeading: coachesCopy.credentialsHeading,
              rankLabel: coachesCopy.rankLabel,
            }}
          />
        ) : (
          <p className="mt-12 rounded-xl border border-line bg-panel p-6 text-muted">
            {activeModalityName
              ? peopleEmptyFiltered(coachesCopy.emptyFiltered, activeModalityName)
              : coachesCopy.empty}
          </p>
        )}
      </div>

      {ctaName ? (
        <section className="bg-accent text-white" data-testid="coaches-cta">
          <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-6 py-12 md:flex-row md:items-center md:justify-between md:py-14">
            <h2 className="font-display text-4xl tracking-wide md:text-5xl">
              {coachesCopy.trainWith.replace("{name}", ctaName)}
            </h2>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/contactos"
                className="inline-flex min-h-12 items-center rounded-md bg-ink px-6 font-semibold text-cream transition hover:bg-ink/90"
              >
                {coachesCopy.bookFreeClass}
              </Link>
              {waDigits ? (
                <a
                  href={`https://wa.me/${waDigits}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-12 items-center rounded-md border border-white/70 px-6 font-semibold text-white transition hover:bg-white/10"
                >
                  {copy.home.whatsapp}
                </a>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
