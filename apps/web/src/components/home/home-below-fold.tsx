import Link from "next/link";
import type { ReactNode } from "react";
import { publicGet } from "@/lib/api";
import { mediaUrl } from "@/lib/utils";
import { getPublicModules } from "@/lib/modules";
import {
  getPublicSponsors,
  pageOf,
  siteLimit,
  whatsappDigits,
  type SiteContentBundle,
} from "@/lib/site-content";
import { PublicPlansSection } from "@/components/public-plans";
import { SponsorStrip } from "@/components/sponsor-strip";
import { HomeSchedulePreview } from "@/components/home-schedule-preview";
import { HomeClubSection } from "@/components/home/home-club-section";
import { HomeContactSection } from "@/components/home/home-contact-section";
import { HomeCtaBand } from "@/components/home/home-cta-band";
import { HomeFaqContactSection } from "@/components/home/home-faq-contact-section";
import { HomeModalitiesSection } from "@/components/home/home-modalities-section";
import { HomeNewsEventsSection } from "@/components/home/home-news-events-section";
import { HomePeopleSection } from "@/components/home/home-people-section";
import type {
  HomeContact,
  HomeData,
  HomeEvent,
  HomePerson,
  HomePost,
} from "@/components/home/types";
import type { PublicLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { resolveMapEmbedUrl } from "@/lib/maps";
import {
  normalizeHomeSectionOrder,
  normalizeHomeSectionVisibility,
  shouldRenderHomeSection,
  type HomeSectionKey,
} from "@/lib/home-sections";
import {
  scheduleExceptionQueryRange,
  type ScheduleException,
  type ScheduleSlot,
} from "@/lib/schedule-week";
import { pickHomeFeatured, pickHomePeople } from "@vh/shared";
import { withLocalizedModalities } from "@/lib/people-public";
import {
  collectPublicNavPaths,
  getPublicNav,
  resolvedPublicNavPaths,
} from "@/lib/nav-api";
import { getNavContentFlags } from "@/lib/nav-content";

/** Fetch a public list only when its section can render; otherwise skip the request. */
function listIf<T>(wanted: boolean, path: string): Promise<T[]> {
  return wanted ? publicGet<T[]>(path).catch(() => [] as T[]) : Promise.resolve([] as T[]);
}

type Props = {
  locale: PublicLocale;
  content: SiteContentBundle;
  /** Already loaded for the hero (null when the API failed): order, visibility, club copy. */
  home: HomeData | null;
  /** Week slots, already localized for the hero. */
  slots: ScheduleSlot[];
  /** The hero's range, so both halves of the page agree on «today». */
  exceptionRange: ReturnType<typeof scheduleExceptionQueryRange>;
};

/**
 * Every home section under the hero. The page renders it inside <Suspense>, so the hero is
 * sent (and painted) without waiting for these requests; the sections stream into the same
 * HTML response when they are ready, still server-rendered for search engines.
 */
export async function HomeBelowFold({ locale, content, home, slots, exceptionRange }: Props) {
  const copy = t(locale);
  const settings = content.settings;
  const featuredMax = siteLimit(settings, "homeFeaturedMax");
  const newsCount = siteLimit(settings, "homeNewsCount");
  const eventsCount = siteLimit(settings, "homeEventsCount");
  const noticeDaysAhead = siteLimit(settings, "scheduleNoticeDaysAhead");

  const [contact, modules, exceptions] = await Promise.all([
    publicGet<HomeContact>("/api/public/contact").catch(() => null),
    getPublicModules(),
    publicGet<ScheduleException[]>(
      `/api/public/schedule-exceptions?from=${exceptionRange.from}&to=${exceptionRange.to}`,
    ).catch(() => [] as ScheduleException[]),
  ]);
  const order = normalizeHomeSectionOrder(home?.sectionOrder);
  const visibility = normalizeHomeSectionVisibility(home?.sectionVisibility);

  const wantsNews = visibility.newsEvents && modules.news;
  const wantsEvents = visibility.newsEvents && modules.events;
  const [fighters, coaches, events, posts, sponsors, apiNav, navContent] = await Promise.all([
    listIf<HomePerson>(visibility.people, "/api/public/people?role=FIGHTER"),
    listIf<HomePerson>(visibility.people, "/api/public/people?role=COACH"),
    // Upcoming only (today or later, Lisbon), soonest first, at most homeEventsCount.
    listIf<HomeEvent>(wantsEvents, `/api/public/events?upcoming=1&limit=${eventsCount}`),
    listIf<HomePost>(wantsNews, "/api/public/posts"),
    visibility.sponsors && modules.sponsors ? getPublicSponsors() : Promise.resolve([]),
    getPublicNav(),
    getNavContentFlags(modules),
  ]);
  const publicNavPaths = apiNav
    ? collectPublicNavPaths(apiNav)
    : resolvedPublicNavPaths(modules, navContent);

  const publishedModalities = content.modalities.filter((m) => m.published !== false);
  const modalities = pickHomeFeatured(publishedModalities, featuredMax);
  const modalityCatalog = publishedModalities.map((m) => ({
    id: m.id,
    name: m.name,
    slug: m.slug,
  }));
  // People: every one marked «Mostrar na página inicial» (the carousel pages through them);
  // featuredMax only sets how many show when nobody is marked.
  const homeCoaches = pickHomePeople(withLocalizedModalities(coaches, modalityCatalog), featuredMax);
  const homeFighters = pickHomePeople(
    withLocalizedModalities(fighters, modalityCatalog),
    featuredMax,
  );
  const faq = modules.faq ? content.faq : [];
  const address = contact?.address?.trim() || content.settings?.associationAddress?.trim() || null;
  const phone = contact?.phone?.trim() || null;
  const email = contact?.email?.trim() || null;
  const waDigits = whatsappDigits(content.settings?.associationWhatsapp) || whatsappDigits(phone);
  const clubIntro = home?.clubIntro?.trim() || home?.bodyText?.trim() || copy.home.teamBody;
  const hasMap = Boolean(resolveMapEmbedUrl(contact?.mapEmbedUrl, address));
  const hasCoords =
    typeof contact?.latitude === "number" &&
    Number.isFinite(contact.latitude) &&
    typeof contact?.longitude === "number" &&
    Number.isFinite(contact.longitude);
  const clubName = content.settings?.clubName ?? null;
  const logoUrl = mediaUrl(home?.logoKey, home?.updatedAt) ?? "/logo.png";

  const show = (key: HomeSectionKey, hasContent: boolean) =>
    shouldRenderHomeSection(visibility, key, hasContent);

  const showFaq = show("faq", faq.length > 0);
  const showContact = show(
    "contact",
    Boolean(address || phone || email || hasMap || hasCoords),
  );

  const sections: Record<HomeSectionKey, ReactNode> = {
    club: show("club", Boolean(clubIntro)) && (
      <HomeClubSection
        key="club"
        locale={locale}
        intro={clubIntro}
        showHistoryLink={modules.history}
        heading={home?.clubHeading}
        linkLabel={home?.clubLinkLabel}
        pillars={[
          {
            icon: home?.clubPillar1Icon,
            title: home?.clubPillar1Title,
            text: home?.clubPillar1Text,
          },
          {
            icon: home?.clubPillar2Icon,
            title: home?.clubPillar2Title,
            text: home?.clubPillar2Text,
          },
          {
            icon: home?.clubPillar3Icon,
            title: home?.clubPillar3Title,
            text: home?.clubPillar3Text,
          },
        ]}
      />
    ),
    modalities: show("modalities", modalities.length > 0) && (
      <HomeModalitiesSection
        key="modalities"
        locale={locale}
        modalities={modalities}
        totalCount={publishedModalities.length}
        slots={slots}
        clubName={clubName}
      />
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
        noticeDaysAhead={noticeDaysAhead}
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
          until: copy.home.until,
          weekdays: copy.weekdays,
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
        clubName={clubName}
        founderId={content.settings?.founder?.id ?? null}
        foundedYear={content.settings?.historyFoundedYear ?? null}
      />
    ),
    plans: show("plans", modules.payments) && (
      <div key="plans">
        <PublicPlansSection />
        <div className="border-t border-line bg-panel px-6 py-8 text-center">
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
        newsCount={newsCount}
        eventsCount={eventsCount}
        eventsPage={pageOf(content, "home.events")}
      />
    ),
    sponsors: show("sponsors", sponsors.length > 0) && (
      <SponsorStrip
        key="sponsors"
        sponsors={sponsors}
        copy={{
          eyebrow: copy.sponsors.title,
          title: copy.sponsors.homeTitle,
          flatTitle: copy.sponsors.flatTitle,
          intro: copy.sponsors.homeIntro,
          seeAll: copy.footer.seeAll,
          gold: copy.sponsors.tiers.OURO,
          bandTitle: copy.sponsors.bandTitle,
          bandText: copy.sponsors.bandText,
          bandCta: copy.sponsors.bandCta,
        }}
      />
    ),
    // FAQ + contact share one side-by-side section; contact alone still renders if FAQ is off.
    faq: (showFaq || showContact) && (
      <div key="faq-contact">
        <HomeCtaBand locale={locale} waDigits={waDigits} phone={phone} />
        <HomeFaqContactSection
          locale={locale}
          faq={faq}
          showFaq={showFaq}
          showContact={showContact}
          contact={contact}
          address={address}
          phone={phone}
          email={email}
          clubName={clubName}
          logoUrl={logoUrl}
        />
      </div>
    ),
    contact: null,
  };

  // If FAQ is hidden but contact is ordered alone, still show CTA + contact.
  if (!showFaq && showContact && !order.includes("faq")) {
    sections.contact = (
      <div key="contact-only">
        <HomeCtaBand locale={locale} waDigits={waDigits} phone={phone} />
        <HomeContactSection
          locale={locale}
          contact={contact}
          address={address}
          phone={phone}
          email={email}
        />
      </div>
    );
  }

  return <>{order.map((key) => sections[key] || null)}</>;
}
