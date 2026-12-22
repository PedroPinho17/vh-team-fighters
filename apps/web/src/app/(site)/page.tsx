import type { Metadata } from "next";
import { Suspense } from "react";
import { publicGet } from "@/lib/api";
import { mediaUrl } from "@/lib/utils";
import { getSiteContent, siteLimit } from "@/lib/site-content";
import { buildHomeHeroStats, HomeHero } from "@/components/home/home-hero";
import { HomeBelowFold } from "@/components/home/home-below-fold";
import { HomeSectionsSkeleton } from "@/components/home/home-sections-skeleton";
import type { HomeData } from "@/components/home/types";
import { getRequestLocale } from "@/lib/locale-server";
import { t } from "@/lib/i18n";
import {
  nextTrainingSlot,
  scheduleExceptionQueryRange,
  withLocalizedSlotModalities,
  type ScheduleSlot,
} from "@/lib/schedule-week";
import { getBrandConfig } from "@vh/shared";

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
      title: settings?.clubName ?? getBrandConfig().clubName,
      description: settings?.footerSlogan ?? description,
    },
  };
}

/**
 * Only what the hero shows is awaited here (site content, /home, /schedule), so the hero is
 * sent and painted first. Everything under it (people, events, news, sponsors, contact…)
 * streams in through <Suspense>, inside the same server-rendered HTML response.
 */
export default async function HomePage() {
  const locale = await getRequestLocale();
  const copy = t(locale);
  const [content, home, rawSlots] = await Promise.all([
    getSiteContent(),
    publicGet<HomeData>("/api/public/home").catch(() => null),
    publicGet<ScheduleSlot[]>("/api/public/schedule").catch(() => [] as ScheduleSlot[]),
  ]);
  const settings = content.settings;
  const noticeDaysAhead = siteLimit(settings, "scheduleNoticeDaysAhead");
  const exceptionRange = scheduleExceptionQueryRange(undefined, noticeDaysAhead);

  const heroImage = mediaUrl(home?.heroImageKey, home?.updatedAt) ?? null;
  const publishedModalities = content.modalities.filter((m) => m.published !== false);
  const modalityCatalog = publishedModalities.map((m) => ({
    id: m.id,
    name: m.name,
    slug: m.slug,
  }));
  const slots = withLocalizedSlotModalities(rawSlots, modalityCatalog);
  const heroStats = buildHomeHeroStats(locale, {
    modalityCount: publishedModalities.length,
    foundedYear: settings?.historyFoundedYear,
    slots,
  });

  return (
    <>
      <HomeHero
        locale={locale}
        home={home}
        heroImage={heroImage}
        clubName={settings?.clubName ?? null}
        footerSlogan={settings?.footerSlogan}
        stats={heroStats}
        today={exceptionRange.todayWeekday}
        nextSlot={nextTrainingSlot(slots)}
      />
      <Suspense fallback={<HomeSectionsSkeleton label={copy.home.sectionsLoading} />}>
        <HomeBelowFold
          locale={locale}
          content={content}
          home={home}
          slots={slots}
          exceptionRange={exceptionRange}
        />
      </Suspense>
    </>
  );
}
