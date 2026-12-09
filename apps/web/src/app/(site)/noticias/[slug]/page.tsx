import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import type { Metadata } from "next";
import { publicGet } from "@/lib/api";
import { mediaUrl } from "@/lib/utils";
import { markdownToHtml } from "@/lib/markdown";
import { getRequestLocale } from "@/lib/locale-server";
import { DATE_LOCALE } from "@/lib/locale";
import { formatDate } from "@/lib/format";
import { t } from "@/lib/i18n";
import { movedPostPath } from "@/lib/slug-redirect";

type Post = {
  slug?: string;
  title: string;
  body: string;
  excerpt?: string | null;
  publishedAt?: string | null;
  coverKey?: string | null;
};

async function loadPost(slug: string) {
  try {
    return await publicGet<Post>(`/api/public/posts/${slug}`);
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = await loadPost(slug);
  if (!post) return { title: t(await getRequestLocale()).news.fallbackTitle };
  return {
    title: post.title,
    description: post.excerpt ?? undefined,
    openGraph: {
      title: post.title,
      description: post.excerpt ?? undefined,
      images: mediaUrl(post.coverKey) ? [{ url: mediaUrl(post.coverKey)! }] : undefined,
    },
  };
}

export default async function NoticiaDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = await loadPost(slug);
  if (!post) notFound();
  // Old slug (the post was renamed): permanent redirect to the current address.
  const moved = movedPostPath(slug, post.slug);
  if (moved) permanentRedirect(moved);

  const locale = await getRequestLocale();
  const copy = t(locale).news;
  const cover = mediaUrl(post.coverKey);
  const html = markdownToHtml(post.body);

  return (
    <div className="bg-ink pt-10 text-cream md:pt-14">
      <article className="mx-auto max-w-3xl px-5 pb-20">
        <Link href="/noticias" className="inline-flex min-h-11 items-center gap-1.5 text-sm uppercase tracking-widest text-accent-bright">
          <span aria-hidden>←</span> {copy.back}
        </Link>
        {cover && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover} alt={post.title} className="mt-6 max-h-[420px] w-full object-cover" />
        )}
        <h1 className="mt-6 font-display text-6xl tracking-wide">{post.title}</h1>
        {post.publishedAt && (
          <p className="mt-3 text-sm text-muted">
            {formatDate(post.publishedAt, { locale: DATE_LOCALE[locale] })}
          </p>
        )}
        <div
          className="prose-vh mt-10 text-lg leading-relaxed text-cream/85"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </article>
    </div>
  );
}
