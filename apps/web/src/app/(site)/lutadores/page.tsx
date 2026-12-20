import Link from "next/link";
import { publicGet } from "@/lib/api";
import type { Metadata } from "next";
import { getRequestLocale } from "@/lib/locale-server";
import { t } from "@/lib/i18n";
import { getSiteContent } from "@/lib/site-content";
import {
  modalitiesWithPeople,
  peopleEmptyFiltered,
  withLocalizedModalities,
  type PublicPerson,
} from "@/lib/people-public";
import { FightersRoster } from "@/components/fighters-roster";
import { PersonModalityFilter } from "@/components/person-modality-filter";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const copy = t(await getRequestLocale()).fighters;
  return { title: copy.title, description: copy.metaDescription };
}

type PageProps = {
  searchParams?: Promise<{ modality?: string; lang?: string; atleta?: string }>;
};

export default async function LutadoresPage({ searchParams }: PageProps) {
  const locale = await getRequestLocale();
  const copy = t(locale);
  const fightersCopy = copy.fighters;
  const params = (await searchParams) ?? {};
  const modalitySlug = params.modality?.trim() || null;
  const lang = params.lang?.trim() || null;
  const atletaId = params.atleta?.trim() || null;

  const [allPeople, content] = await Promise.all([
    publicGet<PublicPerson[]>("/api/public/people?role=FIGHTER").catch(
      () => [] as PublicPerson[],
    ),
    getSiteContent(),
  ]);
  const catalog = content.modalities.filter(
    (m) => m.published !== false && m.slug,
  );
  const localizedPeople = withLocalizedModalities(allPeople, catalog);
  const filterOptions = modalitiesWithPeople(localizedPeople, catalog);
  const people = modalitySlug
    ? localizedPeople.filter((p) =>
        p.modalities?.some((m) => m.slug === modalitySlug),
      )
    : localizedPeople;
  const activeModalityName = modalitySlug
    ? (filterOptions.find((m) => m.slug === modalitySlug)?.name ??
      catalog.find((m) => m.slug === modalitySlug)?.name ??
      modalitySlug)
    : null;

  const athleteCount = localizedPeople.length;
  const worldTitlesRaw = content.settings?.fightersWorldTitlesCount;
  const worldTitlesCount =
    worldTitlesRaw != null && Number.isFinite(Number(worldTitlesRaw))
      ? Number(worldTitlesRaw)
      : null;
  const showKpis = athleteCount > 0 || worldTitlesCount != null;
  const titlesLabel =
    content.settings?.fightersWorldTitlesLabel?.trim() ||
    fightersCopy.titlesStat;
  const athletesLabel =
    athleteCount === 1 ? fightersCopy.athleteStat : fightersCopy.athletesStat;

  return (
    <div className="bg-ink">
      <div className="mx-auto max-w-[1200px] px-6 pb-20 pt-10 md:pt-14">
        <p className="text-sm text-muted">
          {copy.history.breadcrumbClub} /{" "}
          <span className="text-cream">{fightersCopy.title}</span>
        </p>

        <div className="mt-3 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <h1 className="font-display text-6xl tracking-wide text-cream md:text-7xl lg:text-[5.5rem]">
              {fightersCopy.title}
            </h1>
            <p className="mt-3 text-lg text-cream/70">{fightersCopy.intro}</p>
          </div>
          {showKpis ? (
            <dl
              className="flex gap-8 md:shrink-0 md:text-right"
              data-testid="fighters-kpis"
            >
              {athleteCount > 0 ? (
                <div>
                  <dd className="font-display text-4xl text-cream md:text-5xl">
                    {athleteCount}
                  </dd>
                  <dt className="text-sm text-muted">{athletesLabel}</dt>
                </div>
              ) : null}
              {worldTitlesCount != null ? (
                <div>
                  <dd className="font-display text-4xl text-cream md:text-5xl">
                    {worldTitlesCount}
                  </dd>
                  <dt className="text-sm text-muted">{titlesLabel}</dt>
                </div>
              ) : null}
            </dl>
          ) : null}
        </div>

        <PersonModalityFilter
          path="/lutadores"
          options={filterOptions.map((m) => ({ slug: m.slug, name: m.name }))}
          activeSlug={modalitySlug}
          lang={lang}
          allLabel={fightersCopy.filterAll}
          filterLabel={fightersCopy.filterLabel}
          peopleCount={localizedPeople.length}
        />

        {/* No Suspense here: React streams a large boundary as a later segment and reveals it
            after the CTA below has painted, which then jumps (CLS). The page is dynamic, so
            the roster's useSearchParams needs no boundary. */}
        {people.length ? (
          <FightersRoster
            people={people}
            clubName={content.settings?.clubName}
            initialAtletaId={atletaId}
            copy={{
              modalitiesLabel: fightersCopy.modalitiesLabel,
              modalitiesHeading: fightersCopy.modalitiesHeading,
              titlesHeading: fightersCopy.titlesHeading,
              alsoTrains: fightersCopy.alsoTrains,
              viewProfile: fightersCopy.viewProfile,
              competeTitle: fightersCopy.competeTitle,
              competeBody: fightersCopy.competeBody,
              competeCta: fightersCopy.competeCta,
              closeProfile: fightersCopy.closeProfile,
              bioMore: fightersCopy.bioMore,
              bioLess: fightersCopy.bioLess,
              percursoHeading: fightersCopy.percursoHeading,
              percursoCount: fightersCopy.percursoCount,
              percursoRecent: fightersCopy.percursoRecent,
              percursoEarlier: fightersCopy.percursoEarlier,
              percursoShowRecent: fightersCopy.percursoShowRecent,
              previous: fightersCopy.previous,
              next: fightersCopy.next,
              of: fightersCopy.of,
            }}
          />
        ) : (
          <p className="mt-12 rounded-xl border border-line bg-panel p-6 text-muted">
            {activeModalityName
              ? peopleEmptyFiltered(
                  fightersCopy.emptyFiltered,
                  activeModalityName,
                )
              : fightersCopy.empty}
          </p>
        )}
      </div>

      <section className="bg-accent text-white" data-testid="fighters-cta">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-6 py-12 md:flex-row md:items-center md:justify-between md:py-14">
          <div className="max-w-xl">
            <h2 className="font-display text-4xl tracking-wide md:text-5xl">
              {fightersCopy.ctaTitle}
            </h2>
            <p className="mt-2 text-white">{fightersCopy.ctaBody}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/contactos"
              className="inline-flex min-h-12 items-center rounded-md bg-ink px-6 font-semibold text-cream transition hover:bg-ink/90"
            >
              {fightersCopy.bookFreeClass}
            </Link>
            <Link
              href="/horarios"
              className="inline-flex min-h-12 items-center rounded-md border border-white/70 px-6 font-semibold text-white transition hover:bg-white/10"
            >
              {fightersCopy.seeSchedule}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
