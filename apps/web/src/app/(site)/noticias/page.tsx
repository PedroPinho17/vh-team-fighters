import { notFound } from "next/navigation";
import { getPublicModules } from "@/lib/modules";
import Link from "next/link";
import { publicGet } from "@/lib/api";
import { mediaUrl } from "@/lib/utils";
import type { Metadata } from "next";
import { getRequestLocale } from "@/lib/locale-server";
import { DATE_LOCALE } from "@/lib/locale";
import { formatDate } from "@/lib/format";
import { t } from "@/lib/i18n";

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
  const copy = t(locale).news;
  const posts = await publicGet<Post[]>("/api/public/posts").catch(() => [] as Post[]);

  return (
    <div className="bg-ink pt-10 text-cream md:pt-14">
      <div className="mx-auto max-w-6xl px-5 pb-20">
        <h1 className="font-display text-6xl tracking-wide">{copy.title}</h1>
        {posts.length ? (
          <div className="mt-12 grid gap-6 md:grid-cols-2">
            {posts.map((p) => {
              const cover = mediaUrl(p.coverKey);
              return (
                <Link
                  key={p.id}
                  href={`/noticias/${p.slug}`}
                  className="overflow-hidden border border-line bg-panel transition hover:border-accent"
                >
                  <div
                    className="h-44 bg-panel-2 bg-cover bg-center"
                    style={{
                      backgroundImage: cover
                        ? `url(${cover})`
                        : "none",
                    }}
                    role={cover ? "img" : undefined}
                    aria-label={cover ? p.title : undefined}
                  />
                  <div className="p-6">
                    <p className="text-xs uppercase tracking-widest text-muted">
                      {p.publishedAt ? formatDate(p.publishedAt, { locale: DATE_LOCALE[locale] }) : ""}
                    </p>
                    <h2 className="mt-2 font-display text-3xl">{p.title}</h2>
                    {p.excerpt && <p className="mt-3 text-sm text-cream/85">{p.excerpt}</p>}
                  </div>
                </Link>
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
