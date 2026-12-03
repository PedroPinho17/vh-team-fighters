import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicModules } from "@/lib/modules";
import {
  ASSOCIATION_CATEGORY_LABEL,
  getPublicAssociacao,
  getSiteContent,
  pageOf,
  whatsappReserveUrl,
  type AssociationPost,
} from "@/lib/site-content";
import { mediaUrl } from "@/lib/utils";
import { markdownToHtml } from "@/lib/markdown";

export async function generateMetadata(): Promise<Metadata> {
  const content = await getSiteContent();
  const page = pageOf(content, "associacao");
  return {
    title: page?.seoTitle ?? page?.title ?? "Associação",
    description:
      page?.seoDescription ??
      page?.intro ??
      "Noites temáticas, ementas e actividades da Associação VH Team Fighters.",
  };
}

function PostCard({
  post,
  whatsapp,
}: {
  post: AssociationPost;
  whatsapp?: string | null;
}) {
  const image = mediaUrl(post.imageUrl);
  const reserveUrl = post.whatsappReservationEnabled
    ? whatsappReserveUrl(whatsapp, post.title)
    : null;
  const dateLabel = post.eventDate
    ? new Date(post.eventDate).toLocaleDateString("pt-PT", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : null;

  return (
    <article className="overflow-hidden border border-white/10 bg-ink/40">
      {image && (
        <div
          className="aspect-[4/3] bg-cover bg-center"
          style={{ backgroundImage: `url(${image})` }}
          role="img"
          aria-label={post.title}
        />
      )}
      <div className="p-5">
        <p className="text-xs uppercase tracking-widest text-accent">
          {ASSOCIATION_CATEGORY_LABEL[post.category]}
        </p>
        <h3 className="mt-2 font-display text-3xl text-cream">{post.title}</h3>
        {(dateLabel || post.eventTimeLabel) && (
          <p className="mt-2 text-sm text-cream/55">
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
            className="mt-5 inline-flex h-11 items-center rounded-md bg-accent px-5 text-sm font-semibold text-ink transition hover:bg-accent-strong hover:text-cream"
          >
            Reservar / Confirmar no WhatsApp
          </a>
        )}
      </div>
    </article>
  );
}

export default async function AssociacaoPage() {
  const modules = await getPublicModules();
  if (!modules.association) notFound();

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
        <p className="mb-6 text-sm text-cream/50">
          <Link href="/" className="underline hover:text-accent">
            Voltar ao início
          </Link>
        </p>
        <h1 className="font-display text-6xl tracking-wide md:text-7xl">
          {page?.title ?? "Associação VH Team Fighters"}
        </h1>
        {page?.intro && (
          <p className="mt-4 max-w-2xl text-lg text-cream/70">{page.intro}</p>
        )}

        <div className="mt-12 grid gap-6 border border-white/10 bg-panel p-6 md:grid-cols-3">
          <div>
            <p className="text-xs uppercase tracking-widest text-cream/40">Horário</p>
            <p className="mt-2 text-sm leading-relaxed text-cream/80">
              {association?.hours ?? "Consultar noites temáticas e ementas abaixo."}
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-widest text-cream/40">Morada</p>
            <p className="mt-2 text-sm leading-relaxed text-cream/80">
              {association?.address ?? "Rua São Roque 214, 4525-099 Várzea/Canedo"}
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-widest text-cream/40">Redes</p>
            <div className="mt-2 space-y-1 text-sm">
              {instagram ? (
                <a
                  href={instagram.startsWith("http") ? instagram : `https://instagram.com/${instagram.replace(/^@/, "")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent hover:underline"
                >
                  {instagramLabel || "@associacao_vhteamfighters"}
                </a>
              ) : (
                <span className="text-cream/60">@associacao_vhteamfighters</span>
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
            <h2 className="font-display text-4xl tracking-wide">Noites temáticas</h2>
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {nights.map((post) => (
                <PostCard key={post.id} post={post} whatsapp={association?.whatsapp} />
              ))}
            </div>
          </section>
        )}

        {menus.length > 0 && (
          <section className="mt-16">
            <h2 className="font-display text-4xl tracking-wide">Ementa</h2>
            <div className="mt-8 grid gap-6 sm:grid-cols-2">
              {menus.map((post) => (
                <PostCard key={post.id} post={post} whatsapp={association?.whatsapp} />
              ))}
            </div>
          </section>
        )}

        {activities.length > 0 && (
          <section className="mt-16">
            <h2 className="font-display text-4xl tracking-wide">Actividades</h2>
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {activities.map((post) => (
                <PostCard key={post.id} post={post} whatsapp={association?.whatsapp} />
              ))}
            </div>
          </section>
        )}

        {!posts.length && (
          <p className="mt-16 text-cream/55">
            Em breve: noites temáticas, ementas e actividades da associação.
          </p>
        )}
      </div>
    </div>
  );
}
