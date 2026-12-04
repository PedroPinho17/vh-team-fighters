import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { publicGet } from "@/lib/api";
import { getPublicModules } from "@/lib/modules";
import { getRequestLocale } from "@/lib/locale-server";
import { t } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils";

type HistoryPage = {
  title: string;
  intro?: string | null;
  bodyMarkdown?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
};

type Milestone = {
  id: string;
  year: number;
  title: string;
  body: string;
  imageKey?: string | null;
  sortOrder: number;
};

type HistoryPayload = {
  page: HistoryPage | null;
  foundedYear: number | null;
  founderName: string | null;
  milestones: Milestone[];
};

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  const copy = t(locale).history;
  try {
    const data = await publicGet<HistoryPayload>("/api/public/history");
    return {
      title: data.page?.seoTitle || data.page?.title || copy.title,
      description: data.page?.seoDescription || copy.metaDescription,
    };
  } catch {
    return { title: copy.title, description: copy.metaDescription };
  }
}

export default async function HistoriaPage() {
  const locale = await getRequestLocale();
  const copy = t(locale).history;
  const modules = await getPublicModules();
  if (!modules.history) notFound();

  const data = await publicGet<HistoryPayload>("/api/public/history").catch(() => null);
  if (!data) notFound();

  const title = data.page?.title || copy.title;
  const gallery = data.milestones.filter((m) => m.imageKey);

  return (
    <div className="bg-ink text-cream">
      <div className="mx-auto max-w-4xl px-5 pb-20 pt-10 md:pt-14">
        <p className="text-xs uppercase tracking-[0.2em] text-accent-bright">{copy.title}</p>
        <h1 className="mt-3 font-display text-6xl tracking-wide md:text-7xl">{title}</h1>
        {data.page?.intro && (
          <p className="mt-5 max-w-2xl text-lg text-cream/85">{data.page.intro}</p>
        )}

        {(data.foundedYear || data.founderName) && (
          <dl className="mt-10 grid gap-6 border-y border-line py-6 sm:grid-cols-2">
            {data.foundedYear != null && (
              <div>
                <dt className="text-[11px] uppercase tracking-[0.16em] text-muted">{copy.founded}</dt>
                <dd className="mt-2 font-display text-5xl tracking-wide text-cream">
                  {data.foundedYear}
                </dd>
              </div>
            )}
            {data.founderName && (
              <div>
                <dt className="text-[11px] uppercase tracking-[0.16em] text-muted">{copy.founder}</dt>
                <dd className="mt-2 text-xl text-cream">{data.founderName}</dd>
              </div>
            )}
          </dl>
        )}

        {data.page?.bodyMarkdown && (
          <div className="prose-invert mt-10 whitespace-pre-wrap text-cream/85">
            {data.page.bodyMarkdown}
          </div>
        )}

        <section className="mt-16">
          <h2 className="font-display text-4xl tracking-wide">{copy.timeline}</h2>
          {data.milestones.length === 0 ? (
            <p className="mt-6 border border-line bg-panel p-6 text-muted">{copy.empty}</p>
          ) : (
            <ol className="relative mt-10 space-y-0 border-l border-accent/60 pl-8 md:pl-12">
              {data.milestones.map((m) => {
                const image = mediaUrl(m.imageKey);
                return (
                  <li key={m.id} className="relative pb-12 last:pb-0">
                    <span
                      aria-hidden
                      className="absolute -left-[2.15rem] top-2 h-3 w-3 rounded-full bg-accent md:-left-[3.15rem]"
                    />
                    <p className="font-display text-5xl leading-none tracking-wide text-accent-bright md:text-6xl">
                      {m.year}
                    </p>
                    <h3 className="mt-3 text-xl font-semibold text-cream">{m.title}</h3>
                    <p className="mt-2 max-w-xl text-cream/80">{m.body}</p>
                    {image && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={image}
                        alt=""
                        className="mt-5 aspect-[16/10] w-full max-w-md object-cover"
                      />
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        {gallery.length > 1 && (
          <section className="mt-16">
            <h2 className="font-display text-4xl tracking-wide">{copy.gallery}</h2>
            <ul className="mt-6 flex gap-3 overflow-x-auto pb-2">
              {gallery.map((m) => {
                const src = mediaUrl(m.imageKey);
                if (!src) return null;
                return (
                  <li key={`g-${m.id}`} className="shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={src}
                      alt=""
                      className="h-36 w-52 object-cover md:h-44 md:w-64"
                    />
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
