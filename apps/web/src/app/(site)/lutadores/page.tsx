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
import { PersonModalityFilter } from "@/components/person-modality-filter";
import { PersonRoster } from "@/components/person-roster";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const copy = t(await getRequestLocale()).fighters;
  return { title: copy.title, description: copy.metaDescription };
}

type PageProps = {
  searchParams?: Promise<{ modality?: string; lang?: string }>;
};

export default async function LutadoresPage({ searchParams }: PageProps) {
  const locale = await getRequestLocale();
  const copy = t(locale).fighters;
  const params = (await searchParams) ?? {};
  const modalitySlug = params.modality?.trim() || null;
  const lang = params.lang?.trim() || null;

  const [allPeople, content] = await Promise.all([
    publicGet<PublicPerson[]>("/api/public/people?role=FIGHTER").catch(
      () => [] as PublicPerson[],
    ),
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

  return (
    <div className="bg-ink pt-10 md:pt-14">
      <div className="mx-auto max-w-6xl px-5 pb-20">
        <h1 className="font-display text-6xl tracking-wide text-cream">{copy.title}</h1>
        <p className="mt-3 max-w-2xl text-cream/70">{copy.intro}</p>
        <PersonModalityFilter
          path="/lutadores"
          options={filterOptions.map((m) => ({ slug: m.slug, name: m.name }))}
          activeSlug={modalitySlug}
          lang={lang}
          allLabel={copy.filterAll}
          filterLabel={copy.filterLabel}
        />
        {people.length ? (
          <PersonRoster
            people={people}
            showWeight
            copy={{
              modalitiesLabel: copy.modalitiesLabel,
              moreLabel: (n) => `+${n}`,
              readMore: copy.readMore,
              readLess: copy.readLess,
            }}
          />
        ) : (
          <p className="mt-12 text-muted">
            {activeModalityName
              ? peopleEmptyFiltered(copy.emptyFiltered, activeModalityName)
              : copy.empty}
          </p>
        )}
      </div>
    </div>
  );
}
