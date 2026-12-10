import Link from "next/link";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { publicGet } from "@/lib/api";
import { mediaUrl } from "@/lib/utils";
import { getPublicModules } from "@/lib/modules";
import { getPublicSponsors, getSiteContent, pageOf, whatsappDigits } from "@/lib/site-content";
import { FaqAccordion } from "@/components/faq-accordion";
import { PublicPlansSection } from "@/components/public-plans";
import { SponsorStrip } from "@/components/sponsor-strip";
import { HomeSchedulePreview } from "@/components/home-schedule-preview";
import { HomeClubSection } from "@/components/home/home-club-section";
import { HomeContactSection } from "@/components/home/home-contact-section";
import { HomeHero } from "@/components/home/home-hero";
import { HomeModalitiesSection } from "@/components/home/home-modalities-section";
import { HomeNewsEventsSection } from "@/components/home/home-news-events-section";
import { HomePeopleSection } from "@/components/home/home-people-section";
import { HomeQuickInfo } from "@/components/home/home-quick-info";
import type {
  HomeContact,
  HomeData,
  HomeEvent,
  HomePerson,
  HomePost,
} from "@/components/home/types";
import { getRequestLocale } from "@/lib/locale-server";
import { t } from "@/lib/i18n";
import { resolveMapEmbedUrl } from "@/lib/maps";
import {
  normalizeHomeSectionOrder,
  normalizeHomeSectionVisibility,
  shouldRenderHomeSection,
  type HomeSectionKey,
} from "@/lib/home-sections";
import {
  nextTrainingSlot,
  scheduleExceptionQueryRange,
  withLocalizedSlotModalities,
  type ScheduleException,
  type ScheduleSlot,
} from "@/lib/schedule-week";
import { pickHomeFeatured } from "@vh/shared";
import { withLocalizedModalities } from "@/lib/people-public";
import {
  collectPublicNavPaths,
  getPublicNav,
  resolvedPublicNavPaths,
} from "@/lib/nav-api";
import { getNavContentFlags } from "@/lib/nav-content";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  const copy = t(locale);
  const settings = (await getSiteContent()).settings;
  const title = settings?.defaultSeoTitle ?? copy.nav["/"];
  const description = settings?.defaultSeoDescription ?? copy.home.subtitle;
  return {
    title: title === settings?.clubName ? copy.nav["/"] : title,
    description,
    openGraph: {
      title: settings?.clubName ?? "VH Team Fighters",
      description: settings?.footerSlogan ?? description,
    },
  };
}

/** Fetch a public list only when its section can render; otherwise skip the request. */
function listIf<T>(wanted: boolean, path: string): Promise<T[]> {
  return wanted ? publicGet<T[]>(path).catch(() => [] as T[]) : Promise.resolve([] as T[]);
}

export default async function HomePage() {
  const locale = await getRequestLocale();
  const copy = t(locale);
  const exceptionRange = scheduleExceptionQueryRange();

  // Everything that decides what to show, in parallel.
  const [home, content, contact, modules, rawSlots, exceptions] = await Promise.all([
    publicGet<HomeData>("/api/public/home").catch(() => null),
    getSiteContent(),
    publicGet<HomeContact>("/api/public/contact").catch(() => null),
    getPublicModules(),
    publicGet<ScheduleSlot[]>("/api/public/schedule").catch(() => [] as ScheduleSlot[]),
    publicGet<ScheduleException[]>(
      `/api/public/schedule-exceptions?from=${exceptionRange.from}&to=${exceptionRange.to}`,
    ).catch(() => [] as ScheduleException[]),
  ]);
  const order = normalizeHomeSectionOrder(home?.sectionOrder);
  const visibility = normalizeHomeSectionVisibility(home?.sectionVisibility);

  // Then only the lists of sections that are visible and whose module is on.
  const wantsNews = visibility.newsEvents && modules.news;
  const wantsEvents = visibility.newsEvents && modules.events;
  const [fighters, coaches, events, posts, sponsors, apiNav, navContent] = await Promise.all([
    listIf<HomePerson>(visibility.people, "/api/public/people?role=FIGHTER"),
    listIf<HomePerson>(visibility.people, "/api/public/people?role=COACH"),
    listIf<HomeEvent>(wantsEvents, "/api/public/events"),
    listIf<HomePost>(wantsNews, "/api/public/posts"),
    visibility.sponsors && modules.sponsors ? getPublicSponsors() : Promise.resolve([]),
    getPublicNav(),
    getNavContentFlags(modules),
  ]);
  const publicNavPaths = apiNav
    ? collectPublicNavPaths(apiNav)
    : resolvedPublicNavPaths(modules, navContent);

  const heroImage = mediaUrl(home?.heroImageKey, home?.updatedAt) ?? null;
  // Featured modalities (max 3, by order); none featured → the first 3 published.
  const modalities = pickHomeFeatured(content.modalities.filter((m) => m.published !== false));
  const modalityCatalog = content.modalities
    .filter((m) => m.published !== false)
    .map((m) => ({ id: m.id, name: m.name, slug: m.slug }));
  const slots = withLocalizedSlotModalities(rawSlots, modalityCatalog);
  // Featured coaches / fighters (max 3 each); none featured → first 3 published by order.
  // Catalog names are already localized (same as filters / Modalidades).
  const homeCoaches = pickHomeFeatured(withLocalizedModalities(coaches, modalityCatalog));
  const homeFighters = pickHomeFeatured(withLocalizedModalities(fighters, modalityCatalog));
  const faq = modules.faq ? content.faq : [];
  const nextSlot = nextTrainingSlot(slots);
  const address = contact?.address?.trim() || content.settings?.associationAddress?.trim() || null;
  const phone = contact?.phone?.trim() || null;
  const email = contact?.email?.trim() || null;
  const waDigits = whatsappDigits(content.settings?.associationWhatsapp) || whatsappDigits(phone);
  const clubIntro = home?.clubIntro?.trim() || home?.bodyText?.trim() || copy.home.teamBody;
  const hasMap = Boolean(resolveMapEmbedUrl(contact?.mapEmbedUrl, address));

  const show = (key: HomeSectionKey, hasContent: boolean) =>
    shouldRenderHomeSection(visibility, key, hasContent);

  const sections: Record<HomeSectionKey, ReactNode> = {
    club: show("club", Boolean(clubIntro)) && (
      <HomeClubSection key="club" locale={locale} intro={clubIntro} showHistoryLink={modules.history} />
    ),
    modalities: show("modalities", modalities.length > 0) && (
      <HomeModalitiesSection key="modalities" locale={locale} modalities={modalities} />
    ),
    schedule: show("schedule", slots.length > 0 || exceptions.length > 0) && (
      <HomeSchedulePreview
        key="schedule"
        slots={slots}
        exceptions={exceptions}
        week={exceptionRange.week}
        todayYmd={exceptionRange.todayYmd}
        todayWeekday={exceptionRange.todayWeekday}
        locale={locale}
        title={copy.home.schedule}
        empty={copy.home.scheduleEmpty}
        fullLink={copy.home.scheduleFull}
        copy={{
          todayLabel: copy.home.today,
          filterAll: copy.home.scheduleFilterAll,
          closed: copy.schedule.closed,
          specialHours: copy.schedule.specialHours,
          noClasses: copy.schedule.noClasses,
          upcomingNotice: copy.schedule.upcomingNotice,
          dayPickerLabel: copy.schedule.dayPickerLabel,
        }}
      />
    ),
    people: show("people", homeCoaches.length > 0 || homeFighters.length > 0) && (
      <HomePeopleSection
        key="people"
        locale={locale}
        coaches={homeCoaches}
        fighters={homeFighters}
        fightersTitle={pageOf(content, "home.team")?.title}
        fightersSubtitle={pageOf(content, "home.team")?.intro}
        publicNavPaths={publicNavPaths}
      />
    ),
    plans: show("plans", modules.payments) && (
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
    ),
    newsEvents: show("newsEvents", events.length > 0 || posts.length > 0) && (
      <HomeNewsEventsSection
        key="newsEvents"
        locale={locale}
        showEvents={modules.events}
        showNews={modules.news}
        events={events}
        posts={posts}
        eventsPage={pageOf(content, "home.events")}
      />
    ),
    sponsors: show("sponsors", sponsors.length > 0) && (
      <SponsorStrip
        key="sponsors"
        sponsors={sponsors}
        title={copy.footer.sponsors}
        seeAll={copy.footer.seeAll}
      />
    ),
    faq: show("faq", faq.length > 0) && (
      <section key="faq" className="border-t border-line bg-ink text-cream">
        <div className="mx-auto max-w-3xl px-5 py-16 md:py-24">
          <h2 className="font-display text-5xl tracking-wide">{copy.home.faqTitle}</h2>
          <p className="mt-3 text-muted">{copy.home.faqIntro}</p>
          <div className="mt-8">
            <FaqAccordion items={faq} tone="dark" />
          </div>
        </div>
      </section>
    ),
    contact: show("contact", Boolean(address || phone || email || hasMap)) && (
      <HomeContactSection
        key="contact"
        locale={locale}
        contact={contact}
        address={address}
        phone={phone}
        email={email}
      />
    ),
  };

  return (
    <>
      <HomeHero
        locale={locale}
        home={home}
        heroImage={heroImage}
        clubName={content.settings?.clubName}
        footerSlogan={content.settings?.footerSlogan}
      />
      {(nextSlot || address || phone || waDigits) && (
        <HomeQuickInfo
          locale={locale}
          today={exceptionRange.todayWeekday}
          nextSlot={nextSlot}
          address={address}
          phone={phone}
          waDigits={waDigits}
          trialLabel={home?.quickInfoCtaLabel?.trim() || copy.home.trialCta}
        />
      )}
      {order.map((key) => sections[key] || null)}
    </>
  );
}
