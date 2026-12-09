import Link from "next/link";
import type { PublicLocale } from "@/lib/locale";
import { DATE_LOCALE } from "@/lib/locale";
import { formatDate } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { PageContent } from "@/lib/site-content";
import type { HomeEvent, HomePost } from "./types";

type Props = {
  locale: PublicLocale;
  showEvents: boolean;
  showNews: boolean;
  events: HomeEvent[];
  posts: HomePost[];
  /** CMS page "home.events": title and text shown when there are no events. */
  eventsPage?: PageContent | null;
};

export function HomeNewsEventsSection({
  locale,
  showEvents,
  showNews,
  events,
  posts,
  eventsPage,
}: Props) {
  const copy = t(locale);
  const dateLocale = { locale: DATE_LOCALE[locale] };
  return (
    <section className="border-t border-line bg-ink text-cream">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-16 md:grid-cols-2 md:py-24">
        {showEvents && (
          <div>
            <div className="mb-6 flex items-end justify-between gap-4">
              <h2 className="font-display text-4xl tracking-wide md:text-5xl">
                {eventsPage?.title ?? copy.home.events}
              </h2>
              <Link href="/eventos" className="inline-flex min-h-11 items-center text-sm uppercase tracking-widest text-accent-bright">
                {copy.footer.seeAll}
              </Link>
            </div>
            <div className="space-y-3">
              {events.slice(0, 3).map((e) => (
                <Link
                  key={e.id}
                  href={`/eventos/${e.id}`}
                  className="flex flex-col gap-1 border-b border-line py-4 transition hover:border-accent"
                >
                  <span className="font-display text-2xl">{e.title}</span>
                  <span className="text-sm text-muted">
                    {formatDate(e.date, dateLocale)}
                    {e.location ? ` · ${e.location}` : ""}
                  </span>
                </Link>
              ))}
              {!events.length && (
                <p className="text-muted">
                  {eventsPage?.bodyMarkdown?.trim() || copy.home.eventsEmpty}
                </p>
              )}
            </div>
          </div>
        )}
        {showNews && (
          <div>
            <div className="mb-6 flex items-end justify-between gap-4">
              <h2 className="font-display text-4xl tracking-wide md:text-5xl">{copy.home.news}</h2>
              <Link href="/noticias" className="inline-flex min-h-11 items-center text-sm uppercase tracking-widest text-accent-bright">
                {copy.footer.seeAll}
              </Link>
            </div>
            <div className="space-y-3">
              {posts.slice(0, 3).map((p) => (
                <Link
                  key={p.id}
                  href={`/noticias/${p.slug}`}
                  className="block border-b border-line py-4 transition hover:border-accent"
                >
                  <span className="font-display text-2xl">{p.title}</span>
                  {p.publishedAt && (
                    <span className="mt-1 block text-sm text-muted">
                      {formatDate(p.publishedAt, dateLocale)}
                    </span>
                  )}
                  {p.excerpt && <p className="mt-2 line-clamp-2 text-sm text-cream/75">{p.excerpt}</p>}
                </Link>
              ))}
              {!posts.length && <p className="text-muted">{copy.home.newsEmpty}</p>}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
