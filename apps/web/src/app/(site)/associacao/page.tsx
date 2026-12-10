import type { Metadata } from "next";
import Link from "next/link";
import { MapPin, Clock, Share2 } from "lucide-react";
import { notFound } from "next/navigation";
import { AssociationFeaturedEventCard } from "@/components/association-featured-event-card";
import { BrandCover } from "@/components/brand-cover";
import {
  associationCategoryPublicLabel,
  fillAssociationCopy,
  formatAssociationBarDate,
  formatAssociationEventDate,
  getNextAssociationEvent,
  splitAssociationPostsByDate,
} from "@/lib/association-public";
import { t } from "@/lib/i18n";
import type { PublicLocale } from "@/lib/locale";
import { getRequestLocale } from "@/lib/locale-server";
import { mapsSearchUrl } from "@/lib/maps";
import { markdownToHtml } from "@/lib/markdown";
import { getPublicModules } from "@/lib/modules";
import { lisbonTodayYmd } from "@/lib/schedule-week";
import {
  getPublicAssociacao,
  getSiteContent,
  pageOf,
  whatsappDigits,
  whatsappReserveUrl,
  type AssociationPost,
} from "@/lib/site-content";
import { mediaUrl } from "@/lib/utils";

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
  clubName,
}: {
  post: AssociationPost;
  whatsapp?: string | null;
  locale: PublicLocale;
  copy: AssociationCopy;
  clubName?: string | null;
}) {
  const image = mediaUrl(post.imageUrl);
  const reserveUrl = post.whatsappReservationEnabled
    ? whatsappReserveUrl(whatsapp, post.title, copy.whatsappMessage)
    : null;
  const dateLabel = post.eventDate ? formatAssociationEventDate(post.eventDate, locale) : null;
  const timeLabel = post.eventTimeLabel?.trim() || null;
  const categoryLabel = associationCategoryPublicLabel(post.category, copy);

  return (
    <article className="overflow-hidden rounded-xl border border-line bg-panel">
      <div className="relative aspect-square bg-ink/60 p-3">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={image}
            alt={post.title}
            className="h-full w-full object-contain"
          />
        ) : (
          <BrandCover clubName={clubName} subtitle={categoryLabel ?? undefined} />
        )}
      </div>
      <div className="p-5">
        {categoryLabel ? (
          <p className="inline-flex rounded-sm bg-accent px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-white">
            {categoryLabel}
          </p>
        ) : null}
        <h3 className={`font-display text-3xl tracking-wide text-cream${categoryLabel ? " mt-3" : ""}`}>
          {post.title}
        </h3>
        {(dateLabel || timeLabel) && (
          <p className="mt-2 text-sm text-muted" data-testid="association-post-date">
            {[dateLabel, timeLabel].filter(Boolean).join(" · ")}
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
            className="mt-5 inline-flex min-h-11 items-center rounded-md bg-accent px-5 text-sm font-semibold text-white transition hover:bg-accent-strong"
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
  const { upcoming, past } = splitAssociationPostsByDate(posts, lisbonTodayYmd());
  const nextEvent = getNextAssociationEvent(posts);
  const bodyHtml = page?.bodyMarkdown ? markdownToHtml(page.bodyMarkdown) : "";
  const clubName = content.settings?.clubName ?? null;

  const instagram = association?.instagram?.trim() || null;
  const instagramHref = instagram
    ? instagram.startsWith("http")
      ? instagram
      : `https://instagram.com/${instagram.replace(/^@/, "")}`
    : null;
  const instagramLabel = instagram?.includes("instagram.com/")
    ? `@${instagram.split("/").filter(Boolean).pop()}`
    : instagram;
  const address = association?.address?.trim() || null;
  const hours = association?.hours?.trim() || null;
  const waDigits =
    whatsappDigits(association?.whatsapp) ||
    whatsappDigits(content.settings?.associationWhatsapp);

  return (
    <div className="bg-ink text-cream">
      <div className="mx-auto max-w-[1200px] px-6 pb-20 pt-10 md:pt-14">
        <div className="grid gap-10 md:grid-cols-2 md:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent-bright">
              {copy.metaTitle}
            </p>
            <h1 className="mt-3 font-display text-6xl tracking-wide md:text-7xl lg:text-[5rem]">
              {page?.title ?? copy.fallbackTitle}
            </h1>
            {page?.intro ? (
              <p className="mt-4 max-w-xl text-lg leading-relaxed text-cream/75">{page.intro}</p>
            ) : null}
            <div className="mt-8 flex flex-wrap gap-3">
              <a
                href="#eventos"
                className="inline-flex min-h-12 items-center rounded-md bg-accent px-6 font-semibold text-white hover:bg-accent-strong"
              >
                {copy.seeUpcomingEvents}
              </a>
              <Link
                href="/contactos"
                className="inline-flex min-h-12 items-center rounded-md border border-line-strong px-6 font-semibold text-cream hover:border-accent"
              >
                {copy.becomeMember}
              </Link>
            </div>
          </div>
          {nextEvent ? (
            <AssociationFeaturedEventCard
              locale={locale}
              postId={nextEvent.post.id}
              title={nextEvent.post.title}
              categoryLabel={associationCategoryPublicLabel(nextEvent.post.category, copy)}
              description={nextEvent.post.description}
              imageUrl={mediaUrl(nextEvent.post.imageUrl)}
              eventDate={nextEvent.post.eventDate!.trim()}
              eventTimeLabel={nextEvent.post.eventTimeLabel}
              state={nextEvent.state}
              daysLeft={nextEvent.daysLeft}
              location={address}
              whatsappHref={
                nextEvent.post.whatsappReservationEnabled && waDigits
                  ? `https://wa.me/${waDigits}?text=${encodeURIComponent(
                      fillAssociationCopy(copy.reserveWhatsappPrefill, {
                        title: nextEvent.post.title,
                        data: [
                          formatAssociationBarDate(nextEvent.post.eventDate!.trim(), locale),
                          nextEvent.post.eventTimeLabel?.trim() || null,
                        ]
                          .filter(Boolean)
                          .join(" · "),
                      }),
                    )}`
                  : null
              }
              copy={{
                nextEventEyebrow: copy.nextEventEyebrow,
                badgeToday: copy.badgeToday,
                badgeTomorrow: copy.badgeTomorrow,
                badgeSoon: copy.badgeSoon,
                reserveWhatsapp: copy.reserveWhatsapp,
                addToCalendar: copy.addToCalendar,
              }}
            />
          ) : (
            <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-line bg-panel">
              <BrandCover clubName={clubName} subtitle={copy.metaTitle} />
            </div>
          )}
        </div>

        <div className="mt-12 grid gap-6 border-y border-line py-8 md:grid-cols-3">
          <div>
            <p className="inline-flex items-center gap-2 text-xs uppercase tracking-widest text-muted">
              <MapPin className="h-4 w-4 text-accent-bright" aria-hidden />
              {copy.addressLabel}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-cream/85">
              {address ?? "—"}
            </p>
            {address ? (
              <a
                href={mapsSearchUrl(address)}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex min-h-11 items-center text-sm text-accent-bright hover:text-cream"
              >
                {messages.howToGet}
                <span aria-hidden className="ml-1">
                  →
                </span>
              </a>
            ) : null}
          </div>
          <div>
            <p className="inline-flex items-center gap-2 text-xs uppercase tracking-widest text-muted">
              <Clock className="h-4 w-4 text-accent-bright" aria-hidden />
              {copy.whenOpen}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-cream/85">
              {hours ?? copy.hoursFallback}
            </p>
          </div>
          <div>
            <p className="inline-flex items-center gap-2 text-xs uppercase tracking-widest text-muted">
              <Share2 className="h-4 w-4 text-accent-bright" aria-hidden />
              {copy.social}
            </p>
            <div className="mt-2 space-y-1 text-sm">
              {instagramHref ? (
                <a
                  href={instagramHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center text-accent-bright hover:underline"
                >
                  {instagramLabel}
                </a>
              ) : null}
              {waDigits ? (
                <a
                  href={`https://wa.me/${waDigits}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block min-h-11 text-accent-bright hover:underline"
                >
                  {messages.home.whatsapp}
                </a>
              ) : null}
            </div>
          </div>
        </div>

        {bodyHtml ? (
          <section className="mt-16">
            <h2 className="font-display text-4xl tracking-wide md:text-5xl">{copy.whatWeDo}</h2>
            <div
              className="prose-vh mt-6 max-w-[720px] text-cream/80"
              dangerouslySetInnerHTML={{ __html: bodyHtml }}
            />
          </section>
        ) : null}

        <section id="eventos" className="mt-16 scroll-mt-28">
          <h2 className="font-display text-4xl tracking-wide md:text-5xl">{copy.upcomingEvents}</h2>
          {upcoming.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-line-strong px-6 py-10 text-center">
              <p className="text-muted">{copy.upcomingEmpty}</p>
              {instagramHref ? (
                <a
                  href={instagramHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex min-h-11 items-center rounded-md border border-line-strong px-5 text-sm font-semibold text-cream hover:border-accent"
                >
                  {copy.followInstagram}
                  {instagramLabel ? ` ${instagramLabel}` : ""}
                </a>
              ) : null}
            </div>
          ) : (
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {upcoming.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  whatsapp={association?.whatsapp}
                  locale={locale}
                  copy={copy}
                  clubName={clubName}
                />
              ))}
            </div>
          )}
        </section>

        {past.length > 0 ? (
          <section className="mt-16">
            <h2 className="font-display text-4xl tracking-wide md:text-5xl">{copy.pastEvents}</h2>
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {past.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  whatsapp={association?.whatsapp}
                  locale={locale}
                  copy={copy}
                  clubName={clubName}
                />
              ))}
            </div>
          </section>
        ) : null}
      </div>

      <section className="bg-accent text-white" data-testid="association-member-cta">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-6 py-12 md:flex-row md:items-center md:justify-between md:py-14">
          <div>
            <h2 className="font-display text-4xl tracking-wide md:text-5xl">{copy.becomeMemberTitle}</h2>
            <p className="mt-2 text-white/90">{copy.becomeMemberBody}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/contactos"
              className="inline-flex min-h-12 items-center rounded-md bg-ink px-6 font-semibold text-cream"
            >
              {copy.wantMember}
            </Link>
            {waDigits ? (
              <a
                href={`https://wa.me/${waDigits}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-12 items-center rounded-md border border-white/70 px-6 font-semibold"
              >
                {messages.home.whatsapp}
              </a>
            ) : null}
          </div>
        </div>
      </section>
    </div>
  );
}
