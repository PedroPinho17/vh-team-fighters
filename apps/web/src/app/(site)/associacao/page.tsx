import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicModules } from "@/lib/modules";
import {
  getPublicAssociacao,
  getSiteContent,
  pageOf,
  whatsappReserveUrl,
  type AssociationPost,
} from "@/lib/site-content";
import { mediaUrl } from "@/lib/utils";
import { markdownToHtml } from "@/lib/markdown";
import { getRequestLocale } from "@/lib/locale-server";
import { DATE_LOCALE, type PublicLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";

type AssociationCopy = ReturnType<typeof t>["association"];

export async function generateMetadata(): Promise<Metadata> {
  const [content, locale] = await Promise.all([getSiteContent(), getRequestLocale()]);
  const copy = t(locale).association;
  const page = pageOf(content, "associacao");
  return {
    title: page?.seoTitle ?? page?.title ?? copy.metaTitle,
    description: page?.seoDescription ?? page?.intro ?? copy.metaDescription,
  };
}

function PostCard({
  post,
  whatsapp,
  locale,
  copy,
}: {
  post: AssociationPost;
  whatsapp?: string | null;
  locale: PublicLocale;
  copy: AssociationCopy;
}) {
  const image = mediaUrl(post.imageUrl);
  const reserveUrl = post.whatsappReservationEnabled
    ? whatsappReserveUrl(whatsapp, post.title, copy.whatsappMessage)
    : null;
  const dateLabel = post.eventDate
    ? new Date(post.eventDate).toLocaleDateString(DATE_LOCALE[locale], {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : null;

  return (
    <article className="overflow-hidden border border-line bg-ink/40">
      {image && (
        <div
          className="aspect-[4/3] bg-cover bg-center"
          style={{ backgroundImage: `url(${image})` }}
          role="img"
          aria-label={post.title}
        />
      )}
      <div className="p-5">
        <p className="text-xs uppercase tracking-widest text-accent-bright">
          {copy.categories[post.category]}
        </p>
        <h3 className="mt-2 font-display text-3xl text-cream">{post.title}</h3>
        {(dateLabel || post.eventTimeLabel) && (
          <p className="mt-2 text-sm text-muted">
            {[dateLabel, post.eventTimeLabel].filter(Boolean).join(" · ")}
          </p>
        )}
        {post.description && (
          <p className="mt-3 text-sm leading-relaxed text-cream/70">{post.description}</p>
        )}
        {reserveUrl && (
          <a
            href={reserveUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex h-11 items-center rounded-md bg-accent px-5 text-sm font-semibold text-white transition hover:bg-accent-strong hover:text-cream"
          >
            {copy.reserve}
          </a>
        )}
      </div>
    </article>
  );
}

export default async function AssociacaoPage() {
  const modules = await getPublicModules();
  if (!modules.association) notFound();
  const locale = await getRequestLocale();
  const messages = t(locale);
  const copy = messages.association;

  const [payload, content] = await Promise.all([
    getPublicAssociacao(),
    getSiteContent(),
  ]);
  const page = pageOf(content, "associacao");
  const association = payload?.association;
  const posts = payload?.posts ?? [];

  const nights = posts.filter((p) => p.category === "NOITE_TEMATICA");
  const menus = posts.filter((p) => p.category === "EMENTA");
  const activities = posts.filter((p) => p.category === "ATIVIDADE");
  const bodyHtml = page?.bodyMarkdown ? markdownToHtml(page.bodyMarkdown) : "";

  const instagram = association?.instagram;
  const instagramLabel = instagram?.includes("instagram.com/")
    ? `@${instagram.split("/").filter(Boolean).pop()}`
    : instagram;

  return (
    <div className="bg-ink pb-20 pt-10 text-cream md:pt-14">
      <div className="mx-auto max-w-6xl px-5">
        <p className="mb-6 text-sm text-muted">
          <Link href="/" className="underline hover:text-accent-bright">
            {messages.common.backHome}
          </Link>
        </p>
        <h1 className="font-display text-6xl tracking-wide md:text-7xl">
          {page?.title ?? copy.fallbackTitle}
        </h1>
        {page?.intro && (
          <p className="mt-4 max-w-2xl text-lg text-cream/70">{page.intro}</p>
        )}

        <div className="mt-12 grid gap-6 border border-line bg-panel p-6 md:grid-cols-3">
          <div>
            <p className="text-xs uppercase tracking-widest text-muted">{copy.hours}</p>
            <p className="mt-2 text-sm leading-relaxed text-cream/80">
              {association?.hours ?? copy.hoursFallback}
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-widest text-muted">{copy.address}</p>
            <p className="mt-2 text-sm leading-relaxed text-cream/80">
              {association?.address ?? "Rua São Roque 214, 4525-099 Várzea/Canedo"}
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-widest text-muted">{copy.social}</p>
            <div className="mt-2 space-y-1 text-sm">
              {instagram ? (
                <a
                  href={instagram.startsWith("http") ? instagram : `https://instagram.com/${instagram.replace(/^@/, "")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent-bright hover:underline"
                >
                  {instagramLabel || "@associacao_vhteamfighters"}
                </a>
              ) : (
                <span className="text-muted">@associacao_vhteamfighters</span>
              )}
            </div>
          </div>
        </div>

        {bodyHtml && (
          <div
            className="prose-vh mt-10 max-w-3xl text-cream/75"
            dangerouslySetInnerHTML={{ __html: bodyHtml }}
          />
        )}

        {nights.length > 0 && (
          <section className="mt-16">
            <h2 className="font-display text-4xl tracking-wide">{copy.nights}</h2>
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {nights.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  whatsapp={association?.whatsapp}
                  locale={locale}
                  copy={copy}
                />
              ))}
            </div>
          </section>
        )}

        {menus.length > 0 && (
          <section className="mt-16">
            <h2 className="font-display text-4xl tracking-wide">{copy.menu}</h2>
            <div className="mt-8 grid gap-6 sm:grid-cols-2">
              {menus.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  whatsapp={association?.whatsapp}
                  locale={locale}
                  copy={copy}
                />
              ))}
            </div>
          </section>
        )}

        {activities.length > 0 && (
          <section className="mt-16">
            <h2 className="font-display text-4xl tracking-wide">{copy.activities}</h2>
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {activities.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  whatsapp={association?.whatsapp}
                  locale={locale}
                  copy={copy}
                />
              ))}
            </div>
          </section>
        )}

        {!posts.length && (
          <p className="mt-16 text-muted">
            {copy.empty}
          </p>
        )}
      </div>
    </div>
  );
}
