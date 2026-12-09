import { publicGet } from "@/lib/api";
import { mediaUrl } from "@/lib/utils";
import type { Metadata } from "next";
import { getRequestLocale } from "@/lib/locale-server";
import { t } from "@/lib/i18n";
import { getSiteContent } from "@/lib/site-content";
import {
  displayPersonModalities,
  modalitiesWithPeople,
  type PublicPerson,
} from "@/lib/people-public";
import { PersonModalityFilter } from "@/components/person-modality-filter";
import { PersonModalityTags } from "@/components/person-modality-tags";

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
  const filterOptions = modalitiesWithPeople(allPeople, catalog);
  const people = modalitySlug
    ? allPeople.filter((p) => p.modalities?.some((m) => m.slug === modalitySlug))
    : allPeople;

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
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {people.map((p) => {
              const photo = mediaUrl(p.photoKey);
              const modalities = displayPersonModalities(p);
              return (
                <article key={p.id} className="overflow-hidden border border-line bg-panel">
                  <div
                    className="h-56 bg-panel-2 bg-cover bg-center"
                    style={{
                      backgroundImage: photo ? `url(${photo})` : "none",
                    }}
                    role={photo ? "img" : undefined}
                    aria-label={photo ? p.name : undefined}
                  />
                  <div className="p-5">
                    <h2 className="font-display text-3xl text-cream">{p.name}</h2>
                    <PersonModalityTags
                      modalities={modalities}
                      label={copy.modalitiesLabel}
                      moreLabel={(n) => `+${n}`}
                      className="mt-1"
                    />
                    {p.weightKg != null && (
                      <p className="mt-1 text-sm uppercase tracking-widest text-accent-bright">
                        {p.weightKg} kg
                      </p>
                    )}
                    <p className="mt-3 text-sm text-cream/70">{p.bio}</p>
                    {!!p.titles?.length && (
                      <ul className="mt-4 flex flex-wrap gap-2">
                        {p.titles.map((title) => (
                          <li
                            key={title}
                            className="border border-line-strong px-2 py-1 text-xs text-cream/80"
                          >
                            {title}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <p className="mt-12 text-muted">{copy.empty}</p>
        )}
      </div>
    </div>
  );
}
