import { MediaImage } from "@/components/ui/media-image";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getPublicModules } from "@/lib/modules";
import { publicGet } from "@/lib/api";
import { mediaUrl } from "@/lib/utils";
import type { Metadata } from "next";
import { getRequestLocale } from "@/lib/locale-server";
import { getFormat } from "@/lib/format";
import { t } from "@/lib/i18n";
import { BrandCover } from "@/components/brand-cover";
import { NovidadesHeader } from "@/components/novidades-header";
import { getNovidadesCounts } from "@/lib/novidades-counts";
import { getSiteContent } from "@/lib/site-content";
import { PublicPushPrompt } from "@/components/public-push/public-push-prompt";
import { getPublicPushStatus } from "@/lib/public-push-server";

export async function generateMetadata(): Promise<Metadata> {
  const copy = t(await getRequestLocale()).news;
  return { title: copy.title, description: copy.metaDescription };
}

type Post = {
  id: string;
  title: string;
  slug: string;
  excerpt?: string | null;
  publishedAt?: string | null;
  coverKey?: string | null;
};

export default async function NoticiasPage() {
  if (!(await getPublicModules()).news) notFound();
  const locale = await getRequestLocale();
  const { formatDate } = getFormat(locale);
  const copy = t(locale);
  const [posts, counts, content, pushStatus] = await Promise.all([
    publicGet<Post[]>("/api/public/posts").catch(() => [] as Post[]),
    getNovidadesCounts(),
    getSiteContent(),
    getPublicPushStatus(),
  ]);
  const clubName = content.settings?.clubName ?? null;
  const [featured, ...rest] = posts;

  return (
    <div className="bg-ink pt-10 text-cream md:pt-14">
      <div className="mx-auto max-w-[1200px] px-6 pb-20">
        <NovidadesHeader locale={locale} active="noticias" counts={counts} />
        <PublicPushPrompt status={pushStatus} locale={locale} topic="news" className="mb-8" />
        {featured ? (
          <div className="space-y-8">
            <Link
              href={`/noticias/${featured.slug}`}
              className="grid overflow-hidden rounded-2xl border border-line bg-panel transition hover:border-accent md:grid-cols-[1.1fr_0.9fr]"
            >
              <div className="relative aspect-[16/10] bg-panel-2 md:aspect-auto md:min-h-[320px]">
                {mediaUrl(featured.coverKey) ? (
                  <MediaImage
                    src={mediaUrl(featured.coverKey)!}
                    alt=""
                    fill
                    priority
                    sizes="(min-width: 1200px) 620px, (min-width: 768px) 55vw, 100vw"
                    className="object-cover"
                  />
                ) : (
                  <BrandCover clubName={clubName} subtitle={copy.home.brandCoverClub} />
                )}
              </div>
              <div className="flex flex-col justify-center p-6 md:p-8">
                <p className="text-sm text-muted">
                  {featured.publishedAt ? formatDate(featured.publishedAt) : ""}
                </p>
                <h2 className="mt-3 font-display text-4xl tracking-wide md:text-5xl">
                  {featured.title}
                </h2>
                {featured.excerpt ? (
                  <p className="mt-4 text-sm leading-relaxed text-cream/80 md:text-base">
                    {featured.excerpt}
                  </p>
                ) : null}
                <span className="mt-6 inline-flex min-h-11 items-center text-sm text-accent-bright">
                  {copy.news.readMore}
                  <span aria-hidden className="ml-2">
                    →
                  </span>
                </span>
              </div>
            </Link>

            {rest.length > 0 ? (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {rest.map((p) => {
                  const cover = mediaUrl(p.coverKey);
                  return (
                    <Link
                      key={p.id}
                      href={`/noticias/${p.slug}`}
                      className="overflow-hidden rounded-xl border border-line bg-panel transition hover:border-accent"
                    >
                      <div className="relative aspect-video bg-panel-2">
                        {cover ? (
                          <MediaImage
                            src={cover}
                            alt=""
                            fill
                            sizes="(min-width: 1024px) 368px, (min-width: 640px) 50vw, 100vw"
                            className="object-cover"
                          />
                        ) : (
                          <BrandCover clubName={clubName} subtitle={copy.home.brandCoverClub} />
                        )}
                      </div>
                      <div className="p-5">
                        <p className="text-xs uppercase tracking-widest text-muted">
                          {p.publishedAt ? formatDate(p.publishedAt) : ""}
                        </p>
                        <h2 className="mt-2 font-display text-2xl tracking-wide">{p.title}</h2>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : (
          <p className="mt-4 rounded-xl border border-line bg-panel p-6 text-muted">{copy.news.empty}</p>
        )}
      </div>
    </div>
  );
}
