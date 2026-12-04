import Link from "next/link";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { publicGet } from "@/lib/api";
import { mediaUrl } from "@/lib/utils";
import { getPublicModules } from "@/lib/modules";
import {
  getPublicSponsors,
  getSiteContent,
  pageOf,
  whatsappDigits,
} from "@/lib/site-content";
import { FaqAccordion } from "@/components/faq-accordion";
import { PublicPlansSection } from "@/components/public-plans";
import { SponsorStrip } from "@/components/sponsor-strip";
import { HomeSchedulePreview } from "@/components/home-schedule-preview";
import { LazyMap } from "@/components/lazy-map";
import { getRequestLocale } from "@/lib/locale-server";
import { DATE_LOCALE } from "@/lib/locale";
import { t, weekdayLabel } from "@/lib/i18n";
import {
  normalizeHomeSectionOrder,
  normalizeHomeSectionVisibility,
  type HomeSectionKey,
} from "@/lib/home-sections";
import {
  isSlotToday,
  nextTrainingSlot,
  WEEK_DAY_ORDER,
  type ScheduleSlot,
} from "@/lib/schedule-week";

type Home = {
  heroTitle: string;
  heroSubtitle: string;
  bodyText: string;
  ctaPrimaryLabel: string;
  ctaPrimaryHref: string;
  ctaSecondaryLabel?: string | null;
  ctaSecondaryHref?: string | null;
  heroImageKey?: string | null;
  clubIntro?: string | null;
  quickInfoCtaLabel?: string | null;
  sectionOrder?: string[] | null;
  sectionVisibility?: Record<string, boolean> | null;
  updatedAt?: string | Date | null;
};

type Person = {
  id: string;
  name: string;
  role: string;
  bio: string;
  photoKey?: string | null;
};
type Event = { id: string; title: string; date: string; location?: string | null };
type Post = {
  id: string;
  title: string;
  slug: string;
  excerpt?: string | null;
  publishedAt?: string | null;
};
type Contact = {
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  instagramUrl?: string | null;
  facebookUrl?: string | null;
  youtubeUrl?: string | null;
  mapEmbedUrl?: string | null;
  openingHours?: Array<{ day: string; open?: string; close?: string; closed?: boolean }> | null;
};

async function getHome(): Promise<Home | null> {
  try {
    return await publicGet<Home>("/api/public/home");
  } catch {
    return null;
  }
}

function mapsSearchUrl(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  const content = await getSiteContent();
  const settings = content.settings;
  const title = settings?.defaultSeoTitle ?? t(locale).nav["/"];
  const description = settings?.defaultSeoDescription ?? t(locale).home.subtitle;
  return {
    title: title === settings?.clubName ? "Início" : title,
    description,
    openGraph: {
      title: settings?.clubName ?? "VH Team Fighters",
      description: settings?.footerSlogan ?? description,
    },
  };
}

export default async function HomePage() {
  const locale = await getRequestLocale();
  const copy = t(locale);
  const [home, fighters, coaches, events, posts, slots, contact, modules, content] =
    await Promise.all([
      getHome(),
      publicGet<Person[]>("/api/public/people?role=FIGHTER").catch(() => [] as Person[]),
      publicGet<Person[]>("/api/public/people?role=COACH").catch(() => [] as Person[]),
      publicGet<Event[]>("/api/public/events").catch(() => [] as Event[]),
      publicGet<Post[]>("/api/public/posts").catch(() => [] as Post[]),
      publicGet<ScheduleSlot[]>("/api/public/schedule").catch(() => [] as ScheduleSlot[]),
      publicGet<Contact>("/api/public/contact").catch(() => null),
      getPublicModules(),
      getSiteContent(),
    ]);
  const sponsors = modules.sponsors ? await getPublicSponsors() : [];

  const heroImage = mediaUrl(home?.heroImageKey, home?.updatedAt) ?? null;
  const teamPage = pageOf(content, "home.team");
  const eventsPage = pageOf(content, "home.events");
  const modalities = content.modalities.filter((m) => m.published !== false);
  const faq = modules.faq ? content.faq : [];
  const order = normalizeHomeSectionOrder(home?.sectionOrder);
  const visibility = normalizeHomeSectionVisibility(home?.sectionVisibility);

  const nextSlot = nextTrainingSlot(slots);
  const address =
    contact?.address?.trim() || content.settings?.associationAddress?.trim() || null;
  const phone = contact?.phone?.trim() || null;
  const email = contact?.email?.trim() || null;
  const waDigits =
    whatsappDigits(content.settings?.associationWhatsapp) || whatsappDigits(phone);
  const trialLabel = home?.quickInfoCtaLabel?.trim() || copy.home.trialCta;
  const clubIntro =
    home?.clubIntro?.trim() || home?.bodyText?.trim() || copy.home.teamBody;

  function show(key: HomeSectionKey, hasContent: boolean): boolean {
    return visibility[key] && hasContent;
  }

  const sections: Record<HomeSectionKey, ReactNode> = {
    club: show("club", Boolean(clubIntro)) ? (
      <section key="club" className="bg-ink text-cream">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-16 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] md:items-end md:py-24">
          <div>
            <span aria-hidden className="mb-4 block h-1 w-12 bg-accent" />
            <h2 className="font-display text-5xl tracking-wide md:text-6xl">{copy.home.club}</h2>
          </div>
          <div>
            <p className="text-lg leading-relaxed text-cream/85">{clubIntro}</p>
            {modules.history && (
              <Link
                href="/historia"
                className="mt-6 inline-flex text-sm uppercase tracking-widest text-accent-bright hover:text-cream"
              >
                {copy.home.clubLink}
              </Link>
            )}
          </div>
        </div>
      </section>
    ) : null,

    modalities: show("modalities", modalities.length > 0) ? (
      <section key="modalities" className="border-t border-line bg-panel text-cream">
        <div className="mx-auto max-w-6xl px-5 py-16 md:py-24">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-display text-5xl tracking-wide">{copy.home.modalities}</h2>
            <Link
              href="/modalidades"
              className="text-sm uppercase tracking-widest text-accent-bright hover:text-cream"
            >
              {copy.home.modalitiesAll}
            </Link>
          </div>
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {modalities.map((m) => {
              const image = mediaUrl(m.imageUrl);
              return (
                <article key={m.id} className="flex flex-col overflow-hidden border border-line bg-ink">
                  <div className="aspect-[16/10] bg-panel-2">
                    {image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={image} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs uppercase tracking-widest text-muted">
                        {m.name}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <h3 className="font-display text-3xl">{m.name}</h3>
                    <p className="mt-3 text-sm leading-relaxed text-muted">
                      {m.shortDescription || m.description}
                    </p>
                    <Link
                      href={`/horarios#${encodeURIComponent(m.slug || m.name)}`}
                      className="mt-auto pt-5 text-xs font-semibold uppercase tracking-widest text-accent-bright hover:text-cream"
                    >
                      {copy.modalities.scheduleLink}
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>
    ) : null,

    schedule: show("schedule", slots.length > 0) ? (
      <HomeSchedulePreview
        key="schedule"
        slots={slots}
        locale={locale}
        title={copy.home.schedule}
        empty={copy.home.scheduleEmpty}
        filterAll={copy.home.scheduleFilterAll}
        todayLabel={copy.home.today}
        fullLink={copy.home.scheduleFull}
        dayLabel={copy.schedule.day}
        timeLabel={copy.schedule.time}
        modalityLabel={copy.schedule.modality}
        levelLabel={copy.schedule.level}
      />
    ) : null,

    people: show("people", coaches.length > 0 || fighters.length > 0) ? (
      <section key="people" className="border-t border-line bg-ink">
        <div className="mx-auto max-w-6xl space-y-16 px-5 py-16 md:py-24">
          {coaches.length > 0 && (
            <div>
              <div className="mb-8 flex items-end justify-between gap-4">
                <h2 className="font-display text-5xl tracking-wide text-cream">{copy.home.coaches}</h2>
                <Link
                  href="/coaches"
                  className="text-sm uppercase tracking-widest text-accent-bright"
                >
                  {copy.footer.seeAll}
                </Link>
              </div>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {coaches.slice(0, 4).map((p) => {
                  const photo = mediaUrl(p.photoKey);
                  return (
                    <article key={p.id} className="overflow-hidden border border-line bg-panel">
                      <div
                        className="aspect-[4/5] bg-panel-2 bg-cover bg-center"
                        style={photo ? { backgroundImage: `url(${photo})` } : undefined}
                        role={photo ? "img" : undefined}
                        aria-label={photo ? p.name : undefined}
                      />
                      <div className="p-4">
                        <h3 className="font-display text-2xl text-cream">{p.name}</h3>
                        <p className="mt-2 line-clamp-2 text-sm text-muted">{p.bio}</p>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
          {fighters.length > 0 && (
            <div>
              <div className="mb-8 flex items-end justify-between gap-4">
                <h2 className="font-display text-5xl tracking-wide text-cream">
                  {teamPage?.intro?.trim() || copy.home.fighters}
                </h2>
                <Link href="/lutadores" className="text-sm uppercase tracking-widest text-accent-bright">
                  {copy.footer.seeAll}
                </Link>
              </div>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {fighters.slice(0, 4).map((p) => {
                  const photo = mediaUrl(p.photoKey);
                  return (
                    <article key={p.id} className="overflow-hidden border border-line bg-panel">
                      <div
                        className="aspect-[4/5] bg-panel-2 bg-cover bg-center"
                        style={photo ? { backgroundImage: `url(${photo})` } : undefined}
                        role={photo ? "img" : undefined}
                        aria-label={photo ? p.name : undefined}
                      />
                      <div className="p-4">
                        <h3 className="font-display text-2xl text-cream">{p.name}</h3>
                        <p className="mt-2 line-clamp-2 text-sm text-muted">{p.bio}</p>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>
    ) : null,

    plans: show("plans", modules.payments) ? (
      <div key="plans">
        <PublicPlansSection />
        <div className="border-t border-line bg-panel px-5 py-8 text-center">
          <Link
            href="/contactos"
            className="inline-flex h-12 items-center rounded-md bg-accent px-6 font-semibold text-white transition hover:bg-accent-strong"
          >
            {copy.cta.enroll}
          </Link>
        </div>
      </div>
    ) : null,

    newsEvents: show(
      "newsEvents",
      (modules.events && events.length > 0) || (modules.news && posts.length > 0),
    ) ? (
      <section key="newsEvents" className="border-t border-line bg-ink text-cream">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-16 md:grid-cols-2 md:py-24">
          {modules.events && (
            <div>
              <div className="mb-6 flex items-end justify-between gap-4">
                <h2 className="font-display text-4xl tracking-wide md:text-5xl">
                  {eventsPage?.title ?? copy.home.events}
                </h2>
                <Link
                  href="/eventos"
                  className="text-sm uppercase tracking-widest text-accent-bright"
                >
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
                      {new Date(e.date).toLocaleDateString(DATE_LOCALE[locale])}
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
          {modules.news && (
            <div>
              <div className="mb-6 flex items-end justify-between gap-4">
                <h2 className="font-display text-4xl tracking-wide md:text-5xl">{copy.home.news}</h2>
                <Link
                  href="/noticias"
                  className="text-sm uppercase tracking-widest text-accent-bright"
                >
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
                        {new Date(p.publishedAt).toLocaleDateString(DATE_LOCALE[locale])}
                      </span>
                    )}
                    {p.excerpt && (
                      <p className="mt-2 line-clamp-2 text-sm text-cream/75">{p.excerpt}</p>
                    )}
                  </Link>
                ))}
                {!posts.length && <p className="text-muted">{copy.home.newsEmpty}</p>}
              </div>
            </div>
          )}
        </div>
      </section>
    ) : null,

    sponsors: show("sponsors", modules.sponsors && sponsors.length > 0) ? (
      <SponsorStrip
        key="sponsors"
        sponsors={sponsors}
        title={copy.footer.sponsors}
        seeAll={copy.footer.seeAll}
      />
    ) : null,

    faq: show("faq", faq.length > 0) ? (
      <section key="faq" className="border-t border-line bg-ink text-cream">
        <div className="mx-auto max-w-3xl px-5 py-16 md:py-24">
          <h2 className="font-display text-5xl tracking-wide">{copy.home.faqTitle}</h2>
          <p className="mt-3 text-muted">{copy.home.faqIntro}</p>
          <div className="mt-8">
            <FaqAccordion items={faq} tone="dark" />
          </div>
        </div>
      </section>
    ) : null,

    contact: show("contact", Boolean(address || phone || email || contact?.mapEmbedUrl)) ? (
      <section key="contact" className="border-t border-line bg-panel text-cream">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 md:grid-cols-2 md:py-24">
          <div>
            <h2 className="font-display text-5xl tracking-wide">{copy.footer.contact}</h2>
            <dl className="mt-8 space-y-4 text-sm">
              {address && (
                <div>
                  <dt className="uppercase tracking-widest text-muted">{copy.contact.address}</dt>
                  <dd className="mt-1 text-base">
                    {address}
                    <a
                      href={mapsSearchUrl(address)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 block text-sm text-accent-bright hover:text-cream"
                    >
                      {copy.howToGet}
                    </a>
                  </dd>
                </div>
              )}
              {phone && (
                <div>
                  <dt className="uppercase tracking-widest text-muted">{copy.contact.phone}</dt>
                  <dd className="mt-1 text-base">
                    <a href={`tel:${phone.replace(/\s/g, "")}`}>{phone}</a>
                  </dd>
                </div>
              )}
              {email && (
                <div>
                  <dt className="uppercase tracking-widest text-muted">{copy.contact.email}</dt>
                  <dd className="mt-1 text-base">
                    <a href={`mailto:${email}`}>{email}</a>
                  </dd>
                </div>
              )}
              {(contact?.instagramUrl || contact?.facebookUrl || contact?.youtubeUrl) && (
                <div>
                  <dt className="uppercase tracking-widest text-muted">{copy.contact.social}</dt>
                  <dd className="mt-1 flex flex-wrap gap-4">
                    {contact?.instagramUrl && (
                      <a href={contact.instagramUrl} target="_blank" rel="noreferrer" className="text-accent-bright underline">
                        Instagram
                      </a>
                    )}
                    {contact?.facebookUrl && (
                      <a href={contact.facebookUrl} target="_blank" rel="noreferrer" className="text-accent-bright underline">
                        Facebook
                      </a>
                    )}
                    {contact?.youtubeUrl && (
                      <a href={contact.youtubeUrl} target="_blank" rel="noreferrer" className="text-accent-bright underline">
                        YouTube
                      </a>
                    )}
                  </dd>
                </div>
              )}
            </dl>
            {!!contact?.openingHours?.length && (
              <div className="mt-8">
                <h3 className="font-display text-2xl tracking-wide">{copy.contact.hoursTitle}</h3>
                <ul className="mt-3 divide-y divide-line border border-line bg-ink text-sm">
                  {[...(contact.openingHours ?? [])]
                    .sort(
                      (a, b) =>
                        WEEK_DAY_ORDER.indexOf(a.day as (typeof WEEK_DAY_ORDER)[number]) -
                        WEEK_DAY_ORDER.indexOf(b.day as (typeof WEEK_DAY_ORDER)[number]),
                    )
                    .map((h) => (
                      <li key={h.day} className="flex justify-between px-4 py-2.5">
                        <span className="font-semibold">{weekdayLabel(h.day, locale)}</span>
                        <span className="text-cream/85">
                          {h.closed ? copy.contact.closed : `${h.open}–${h.close}`}
                        </span>
                      </li>
                    ))}
                </ul>
              </div>
            )}
            <Link
              href="/contactos"
              className="mt-8 inline-flex h-12 items-center rounded-md border border-cream/30 px-6 font-semibold text-cream transition hover:border-accent hover:text-accent-bright"
            >
              {copy.home.sendMessage}
            </Link>
          </div>
          <div>
            {contact?.mapEmbedUrl && address ? (
              <LazyMap
                embedUrl={contact.mapEmbedUrl}
                title={copy.contact.mapTitle}
                fallbackHref={mapsSearchUrl(address)}
                fallbackLabel={copy.home.openMapExternal}
                privacyHint={copy.home.mapPrivacy}
                loadLabel={copy.home.loadMap}
              />
            ) : address ? (
              <a
                href={mapsSearchUrl(address)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-64 items-center justify-center border border-line bg-ink text-sm uppercase tracking-widest text-accent-bright md:h-72"
              >
                {copy.footer.map}
              </a>
            ) : null}
          </div>
        </div>
      </section>
    ) : null,
  };

  return (
    <>
      <section className="relative min-h-[100svh] overflow-hidden">
        <div
          className="absolute inset-0 bg-ink bg-cover bg-center"
          style={heroImage ? { backgroundImage: `url(${heroImage})` } : undefined}
          role={heroImage ? "img" : undefined}
          aria-label={heroImage ? home?.heroTitle ?? "VH Team Fighters" : undefined}
        />
        {heroImage && <div className="absolute inset-0 bg-ink/70 md:bg-ink/60" />}
        <div className="absolute inset-x-0 bottom-0 h-px bg-line" />
        <div className="relative mx-auto flex min-h-[100svh] max-w-6xl flex-col justify-end px-5 pb-20 pt-32">
          <span aria-hidden className="animate-rise mb-6 block h-1 w-14 bg-accent" />
          <h1 className="animate-rise break-words font-display text-6xl leading-[0.9] tracking-wide text-cream sm:text-7xl md:text-8xl lg:text-9xl">
            {home?.heroTitle ?? content.settings?.clubName ?? "VH Team Fighters"}
          </h1>
          <p className="animate-rise-delay mt-4 max-w-xl text-lg text-cream/80 md:text-xl">
            {home?.heroSubtitle ?? content.settings?.footerSlogan ?? copy.home.subtitle}
          </p>
          <div className="animate-rise-delay mt-8 flex flex-wrap gap-3">
            <Link
              href={home?.ctaPrimaryHref ?? "/contactos"}
              className="inline-flex h-12 items-center rounded-md bg-accent px-6 font-semibold text-white transition hover:bg-accent-strong"
            >
              {home?.ctaPrimaryLabel ?? copy.cta.enroll}
            </Link>
            {home?.ctaSecondaryHref && (
              <Link
                href={home.ctaSecondaryHref}
                className="inline-flex h-12 items-center rounded-md border border-cream/30 px-6 font-semibold text-cream transition hover:border-accent hover:text-accent-bright"
              >
                {home.ctaSecondaryLabel ?? copy.cta.learnMore}
              </Link>
            )}
          </div>
        </div>
      </section>

      {(nextSlot || address || phone || waDigits) && (
        <div className="border-b border-line bg-panel text-cream">
          <div className="mx-auto grid max-w-6xl gap-4 px-5 py-5 sm:grid-cols-2 lg:grid-cols-4 lg:items-center">
            {nextSlot && (
              <div className="text-sm">
                <p className="text-xs uppercase tracking-widest text-muted">
                  {isSlotToday(nextSlot) ? copy.home.today : copy.home.tomorrow} ·{" "}
                  {copy.home.nextTraining}
                </p>
                <p className="mt-1 font-semibold">
                  {weekdayLabel(nextSlot.day, locale)} {nextSlot.startTime}–{nextSlot.endTime}
                </p>
                <p className="text-cream/80">{nextSlot.modality}</p>
              </div>
            )}
            {address && (
              <div className="text-sm">
                <p className="text-xs uppercase tracking-widest text-muted">{copy.contact.address}</p>
                <p className="mt-1 font-semibold">{address}</p>
                <a
                  href={mapsSearchUrl(address)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-block text-accent-bright hover:text-cream"
                >
                  {copy.howToGet}
                </a>
              </div>
            )}
            {(phone || waDigits) && (
              <div className="text-sm">
                <p className="text-xs uppercase tracking-widest text-muted">{copy.contact.phone}</p>
                <div className="mt-1 flex flex-wrap gap-3 font-semibold">
                  {phone && <a href={`tel:${phone.replace(/\s/g, "")}`}>{phone}</a>}
                  {waDigits && (
                    <a
                      href={`https://wa.me/${waDigits}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-accent-bright"
                    >
                      {copy.home.whatsapp}
                    </a>
                  )}
                </div>
              </div>
            )}
            <div className="sm:col-span-2 lg:col-span-1 lg:justify-self-end">
              <Link
                href="/contactos"
                className="inline-flex h-11 w-full items-center justify-center rounded-md bg-accent px-5 text-sm font-semibold text-white transition hover:bg-accent-strong lg:w-auto"
              >
                {trialLabel}
              </Link>
            </div>
          </div>
        </div>
      )}

      {order.map((key) => sections[key])}
    </>
  );
}
