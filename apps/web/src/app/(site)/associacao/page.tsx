import { MediaImage } from "@/components/ui/media-image";
import type { Metadata } from "next";
import Link from "next/link";
import { Clock, Info, MessageCircle, Share2 } from "lucide-react";
import { notFound } from "next/navigation";
import {
  ASSOCIATION_FEATURED_ANCHOR,
  AssociationFeaturedEventCard,
} from "@/components/association-featured-event-card";
import { BrandCover } from "@/components/brand-cover";
import { ClubMap } from "@/components/club-map";
import { HeroCrest } from "@/components/hero-crest";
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
import { mapsDirectionsUrl, mapsSearchUrl } from "@/lib/maps";
import { markdownToHtml } from "@/lib/markdown";
import { getPublicModules } from "@/lib/modules";
import { lisbonTodayYmd } from "@/lib/schedule-week";
import { publicGet } from "@/lib/api";
import {
  getPublicAssociacao,
  getSiteContent,
  pageOf,
  siteLimit,
  whatsappDigits,
  whatsappReserveUrl,
  type AssociationPost,
} from "@/lib/site-content";
import { mediaUrl } from "@/lib/utils";
import { getBrandConfig } from "@vh/shared";

type AssociationCopy = ReturnType<typeof t>["association"];

export async function generateMetadata(): Promise<Metadata> {
  const [content, payload, locale] = await Promise.all([
    getSiteContent(),
    getPublicAssociacao(),
    getRequestLocale(),
  ]);
  const copy = t(locale).association;
  const page = pageOf(content, "associacao");
  const logoKey =
    content.settings?.associationLogoKey?.trim() ||
    payload?.association?.logoKey?.trim() ||
    null;
  const logoOg = logoKey ? mediaUrl(logoKey) : null;
  return {
    title: page?.seoTitle ?? page?.title ?? copy.metaTitle,
    description: page?.seoDescription ?? page?.intro ?? copy.metaDescription,
    ...(logoOg
      ? {
          openGraph: {
            images: [{ url: logoOg }],
          },
        }
      : {}),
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
          <div className="relative h-full w-full">
            <MediaImage
              src={image}
              alt={post.title}
              fill
              sizes="(min-width: 1024px) 368px, (min-width: 640px) 50vw, 100vw"
              className="object-contain"
            />
          </div>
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

  const [payload, content, contact] = await Promise.all([
    getPublicAssociacao(),
    getSiteContent(),
    publicGet<{ address?: string | null; phone?: string | null }>("/api/public/contact").catch(() => null),
  ]);
  const page = pageOf(content, "associacao");
  const association = payload?.association;
  const posts = payload?.posts ?? [];
  const { upcoming, past } = splitAssociationPostsByDate(posts, lisbonTodayYmd());
  // Same window as the top bar (SiteSettings.associationBarDaysBefore; 0 hides the card).
  const nextEvent = getNextAssociationEvent(
    posts,
    undefined,
    siteLimit(content.settings, "associationBarDaysBefore"),
  );
  // The featured event is already at the top: «Próximos eventos» lists the others, and is
  // left out when there are none (with no featured event, its empty state stays).
  const listedUpcoming = nextEvent ? upcoming.filter((p) => p.id !== nextEvent.post.id) : upcoming;
  const showUpcoming = !nextEvent || listedUpcoming.length > 0;
  const bodyHtml = page?.bodyMarkdown ? markdownToHtml(page.bodyMarkdown) : "";
  const clubName = content.settings?.clubName ?? null;
  const siteBrand = getBrandConfig();
  const brand = clubName?.trim() || siteBrand.clubName;
  const associationLogoKey =
    content.settings?.associationLogoKey?.trim() || association?.logoKey?.trim() || null;
  const associationLogoUrl = associationLogoKey ? mediaUrl(associationLogoKey) : null;
  const mapLogoUrl = associationLogoUrl || "/logo.png";

  const instagram =
    association?.instagram?.trim() || content.settings?.associationInstagram?.trim() || null;
  const instagramHref = instagram
    ? instagram.startsWith("http")
      ? instagram
      : `https://instagram.com/${instagram.replace(/^@/, "")}`
    : null;
  const instagramLabel = instagram?.includes("instagram.com/")
    ? `@${instagram.split("/").filter(Boolean).pop()}`
    : instagram;
  const address =
    association?.address?.trim() || content.settings?.associationAddress?.trim() || null;
  const hours =
    association?.hours?.trim() || content.settings?.associationHours?.trim() || null;
  const waDigits =
    whatsappDigits(association?.whatsapp) ||
    whatsappDigits(content.settings?.associationWhatsapp);
  const assocLat =
    typeof content.settings?.associationLatitude === "number" &&
    Number.isFinite(content.settings.associationLatitude)
      ? content.settings.associationLatitude
      : null;
  const assocLng =
    typeof content.settings?.associationLongitude === "number" &&
    Number.isFinite(content.settings.associationLongitude)
      ? content.settings.associationLongitude
      : null;
  const hasAssocCoords = assocLat != null && assocLng != null;
  const gymAddress = contact?.address?.trim() || null;
  const assocDirectionsUrl = hasAssocCoords
    ? mapsDirectionsUrl(assocLat!, assocLng!)
    : address
      ? mapsSearchUrl(address)
      : null;
  const mapTitle = fillAssociationCopy(copy.associationMapTitle, { clubName: brand });
  // Reservations use the same number as the top bar: the association WhatsApp from the
  // settings, else the contact phone. Without the fallback the card hid the button the bar showed.
  const reserveDigits = waDigits || whatsappDigits(contact?.phone);
  const showWhereWeAre = Boolean(address || hasAssocCoords || hours || instagramHref || waDigits);

  return (
    <div className="bg-ink text-cream">
      <div className="mx-auto max-w-[1200px] px-6 pb-20 pt-10 md:pt-14">
        <div className="grid gap-10 md:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] md:items-center md:gap-12">
          <div className="min-w-0">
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
                href={showUpcoming ? "#eventos" : `#${ASSOCIATION_FEATURED_ANCHOR}`}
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
              {modules.association_menu ? (
                <Link
                  href="/associacao/ementa"
                  className="inline-flex min-h-12 items-center rounded-md border border-line-strong px-6 font-semibold text-cream hover:border-accent"
                >
                  {copy.seeDigitalMenu}
                </Link>
              ) : null}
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
              whatsappHref={
                nextEvent.post.whatsappReservationEnabled && reserveDigits
                  ? `https://wa.me/${reserveDigits}?text=${encodeURIComponent(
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
          ) : associationLogoUrl ? (
            <HeroCrest
              src={associationLogoUrl}
              alt={`Logótipo da ${siteBrand.associationName}`}
              crestTestId="association-hero-crest"
              logoTestId="association-hero-logo"
              blendLighten
            />
          ) : (
            <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-line bg-panel">
              <BrandCover clubName={clubName} subtitle={copy.metaTitle} />
            </div>
          )}
        </div>

        {showWhereWeAre ? (
          <section className="mt-14" data-testid="association-where-we-are">
            <h2 className="font-display text-4xl tracking-wide md:text-5xl">{copy.whereWeAre}</h2>
            <p className="mt-3 max-w-2xl text-cream/75">{copy.whereWeAreSubtitle}</p>

            <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
              <div className="order-1" data-testid="association-map-column">
                {hasAssocCoords ? (
                  <ClubMap
                    lat={assocLat}
                    lng={assocLng}
                    address={address}
                    title={mapTitle}
                    directionsUrl={assocDirectionsUrl}
                    logoUrl={mapLogoUrl}
                    heightClass="h-[400px]"
                    copy={{
                      loadLabel: messages.home.loadMap,
                      privacyHint: messages.home.mapPrivacy,
                      howToGet: messages.howToGet,
                      zoomInLabel: messages.home.mapZoomIn,
                      zoomOutLabel: messages.home.mapZoomOut,
                    }}
                  />
                ) : address ? (
                  <ClubMap
                    address={address}
                    title={mapTitle}
                    directionsUrl={assocDirectionsUrl}
                    logoUrl={mapLogoUrl}
                    copy={{
                      loadLabel: messages.home.loadMap,
                      privacyHint: messages.home.mapPrivacy,
                      howToGet: messages.howToGet,
                      zoomInLabel: messages.home.mapZoomIn,
                      zoomOutLabel: messages.home.mapZoomOut,
                    }}
                  />
                ) : null}
              </div>

              <div className="order-2 flex flex-col gap-4">
                <div
                  className="rounded-xl border border-line bg-panel p-5"
                  data-testid="association-info-card"
                >
                  <div>
                    <p className="inline-flex items-center gap-2 text-xs uppercase tracking-widest text-muted">
                      <Clock className="h-4 w-4 text-accent-bright" aria-hidden />
                      {copy.whenOpen}
                    </p>
                    <p className="mt-2 text-sm leading-relaxed text-cream/85">
                      {hours ?? copy.hoursFallback}
                    </p>
                  </div>
                  <div className="mt-5 border-t border-line pt-5">
                    <p className="text-xs uppercase tracking-widest text-muted">
                      {copy.newsAndReservations}
                    </p>
                    <div className="mt-3 space-y-2 text-sm">
                      {instagramHref ? (
                        <a
                          href={instagramHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-11 items-center gap-2 text-accent-bright hover:underline"
                        >
                          <Share2 className="h-4 w-4" aria-hidden />
                          {instagramLabel}
                        </a>
                      ) : null}
                      {waDigits ? (
                        <a
                          href={`https://wa.me/${waDigits}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex min-h-11 items-center gap-2 text-accent-bright hover:underline"
                        >
                          <MessageCircle className="h-4 w-4" aria-hidden />
                          {messages.home.whatsapp}
                        </a>
                      ) : null}
                    </div>
                  </div>
                </div>

                {gymAddress ? (
                  <div
                    className="rounded-xl border border-dashed border-line-strong bg-panel/40 p-5"
                    data-testid="association-gym-callout"
                  >
                    <p className="flex gap-3 text-sm leading-relaxed text-cream/85">
                      <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent-bright" aria-hidden />
                      <span>
                        {fillAssociationCopy(copy.lookingForGym, { address: gymAddress })}
                      </span>
                    </p>
                    <Link
                      href="/contactos"
                      className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-accent-bright hover:text-cream"
                    >
                      {copy.seeGymMap}
                    </Link>
                  </div>
                ) : null}
              </div>
            </div>
          </section>
        ) : null}

        {bodyHtml ? (
          <section className="mt-16">
            <h2 className="font-display text-4xl tracking-wide md:text-5xl">{copy.whatWeDo}</h2>
            <div
              className="prose-vh mt-6 max-w-[720px] text-cream/80"
              dangerouslySetInnerHTML={{ __html: bodyHtml }}
            />
          </section>
        ) : null}

        {showUpcoming ? (
          <section id="eventos" className="mt-16 scroll-mt-28">
            <h2 className="font-display text-4xl tracking-wide md:text-5xl">{copy.upcomingEvents}</h2>
            {listedUpcoming.length === 0 ? (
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
                {listedUpcoming.map((post) => (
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
        ) : null}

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
            <p className="mt-2 text-white">{copy.becomeMemberBody}</p>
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
