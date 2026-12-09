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
  const copy = t(await getRequestLocale()).coaches;
  return { title: copy.title, description: copy.metaDescription };
}

type PageProps = {
  searchParams?: Promise<{ modality?: string; lang?: string }>;
};

export default async function CoachesPage({ searchParams }: PageProps) {
  const locale = await getRequestLocale();
  const copy = t(locale).coaches;
  const params = (await searchParams) ?? {};
  const modalitySlug = params.modality?.trim() || null;
  const lang = params.lang?.trim() || null;

  const [allPeople, content] = await Promise.all([
    publicGet<PublicPerson[]>("/api/public/people?role=COACH").catch(() => [] as PublicPerson[]),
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
          path="/coaches"
          options={filterOptions.map((m) => ({ slug: m.slug, name: m.name }))}
          activeSlug={modalitySlug}
          lang={lang}
          allLabel={copy.filterAll}
          filterLabel={copy.filterLabel}
        />
        {people.length ? (
          <div className="mt-12 grid gap-6 md:grid-cols-2">
            {people.map((p) => {
              const photo = mediaUrl(p.photoKey);
              const modalities = displayPersonModalities(p);
              return (
                <article
                  key={p.id}
                  className="grid gap-0 border border-line bg-panel md:grid-cols-[220px_1fr]"
                >
                  <div
                    className="min-h-52 bg-panel-2 bg-cover bg-center"
                    style={{
                      backgroundImage: photo ? `url(${photo})` : "none",
                    }}
                    role={photo ? "img" : undefined}
                    aria-label={photo ? p.name : undefined}
                  />
                  <div className="p-6">
                    <h2 className="font-display text-3xl text-cream">{p.name}</h2>
                    <PersonModalityTags
                      modalities={modalities}
                      label={copy.modalitiesLabel}
                      moreLabel={(n) => `+${n}`}
                      className="mt-2"
                    />
                    <p className="mt-3 text-sm leading-relaxed text-cream/70">{p.bio}</p>
                    {!!p.titles?.length && (
                      <p className="mt-4 text-xs uppercase tracking-widest text-accent-bright">
                        {p.titles.join(" · ")}
                      </p>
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
